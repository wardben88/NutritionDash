#!/usr/bin/env python3
"""Reconstruct a locally signed public APK from an exact Android build artifact.
Only changed ZIP bytes/copy ranges are published. No private key or password is used here.
"""
import argparse, base64, hashlib, json, re, struct, zlib
from pathlib import Path
from zipfile import ZipFile

LIMIT=100*1024*1024
sha=lambda data: hashlib.sha256(data).hexdigest()
HEX=re.compile(r'^[0-9a-f]{64}$')
def validate(m):
    assert m['schema']==1
    assert re.fullmatch(r'[0-9]{1,3}\.[0-9]{1,3}(?:\.[0-9]{1,3})?',m['version'])
    assert re.fullmatch(r'[0-9a-f]{40}',m['build_sha'])
    assert isinstance(m['run_id'],int) and m['run_id']>0
    for k in ('unsigned_sha256','signed_sha256','certificate_sha256'):
        assert HEX.fullmatch(m[k]),k
    assert 0<m['signed_bytes']<=LIMIT and len(m['ops'])<10000
    assert isinstance(m['literal_bytes'],int) and 0<=m['literal_bytes']<=LIMIT
    return m

def data_offset(data,entry):
    i=entry.header_offset
    assert data[i:i+4]==b'PK\x03\x04'
    n,e=struct.unpack_from('<HH',data,i+26)
    return i+30+n+e

def create(args):
    source=Path(args.unsigned).read_bytes();target=Path(args.signed).read_bytes()
    assert 0<len(source)<=LIMIT and 0<len(target)<=LIMIT
    ops=[];literal=bytearray();pos=0
    def add_literal(payload):
        if payload:
            ops.append(['literal',len(literal),len(payload)]);literal.extend(payload)
    with ZipFile(args.unsigned) as orig, ZipFile(args.signed) as signed:
        by_name={x.filename:x for x in orig.infolist()}
        for e in sorted(signed.infolist(),key=lambda q:q.header_offset):
            old=by_name.get(e.filename)
            if old is None or e.compress_size<=0 or e.compress_size!=old.compress_size:continue
            off=data_offset(target,e);src=data_offset(source,old);n=e.compress_size
            if off<pos or target[off:off+n]!=source[src:src+n]:continue
            add_literal(target[pos:off]);ops.append(['copy',src,n]);pos=off+n
        add_literal(target[pos:])
    m=validate(dict(schema=1,version=args.version,run_id=args.run_id,build_sha=args.build_sha,
                    unsigned_sha256=sha(source),signed_sha256=sha(target),certificate_sha256=args.certificate_sha256,
                    signed_bytes=len(target),literal_bytes=len(literal),ops=ops,literal_zlib_base64=base64.b64encode(zlib.compress(literal,9)).decode()))
    Path(args.manifest).write_text(json.dumps(m,separators=(',',':'))+'\n')
    assert rebuild(m,source)==target
    print('Exact reconstruction verified; manifest bytes:',Path(args.manifest).stat().st_size)

def rebuild(m,source):
    validate(m)
    assert len(source)<=LIMIT and sha(source)==m['unsigned_sha256'],'Unsigned build artifact hash mismatch'
    compressed=base64.b64decode(m['literal_zlib_base64'],validate=True)
    dec=zlib.decompressobj()
    literal=dec.decompress(compressed,m['literal_bytes']+1)
    assert dec.eof and not dec.unused_data and len(literal)==m['literal_bytes'],'Invalid literal size'
    out=bytearray()
    for kind,start,length in m['ops']:
        assert kind in ('copy','literal') and type(start)==int and type(length)==int and start>=0 and length>0
        data=source if kind=='copy' else literal
        assert start+length<=len(data) and len(out)+length<=m['signed_bytes']
        out.extend(data[start:start+length])
    assert len(out)==m['signed_bytes'] and sha(out)==m['signed_sha256'],'Signed APK hash mismatch'
    return bytes(out)

def main():
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest='action',required=True)
    c=sub.add_parser('create');c.add_argument('unsigned');c.add_argument('signed');c.add_argument('manifest');c.add_argument('--version',required=True);c.add_argument('--run-id',required=True,type=int);c.add_argument('--build-sha',required=True);c.add_argument('--certificate-sha256',required=True)
    r=sub.add_parser('rebuild');r.add_argument('manifest');r.add_argument('unsigned');r.add_argument('output')
    a=p.parse_args()
    if a.action=='create':create(a)
    else:
        m=json.loads(Path(a.manifest).read_text());data=rebuild(m,Path(a.unsigned).read_bytes());Path(a.output).write_bytes(data)
        print('Reconstructed signed APK:',m['signed_sha256'])
if __name__=='__main__':main()
