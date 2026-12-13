"""Crea un pacchetto BGAD (dati .mp4 + indice .png) dai file di una cartella.

Serve ad aggiungere file nostri alle risorse servite (es. mappe generate con
mappoi_gen.py): il pacchetto si unisce agli altri con resource_merge.py, come
l'addnl. I record sono come quelli degli OBB 5.0.1: versione 2, nonce in coda,
cifratura 3 (ChaCha8) con la chiave di sessione (la chiave 5.0.1). L'indice e' un
BGI versione 3 senza strato interno, in un record "/" non cifrato: resource_merge
lo legge e ne scrive uno nuovo nel formato completo.

    python -I recon/tools/resource_pack.py [--cache | --reuse] <cartella> <chiave hex> <uscita.mp4> <uscita.png>

I nomi dei file sono i percorsi relativi alla cartella, con «/» (es. stage/x.bin).
"""
import hashlib
import json
import os
import struct
import sys
from multiprocessing import Pool

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bgad                                             # noqa: E402
import resource_cache                                   # noqa: E402
from resource_index import obfuscate_name, record      # noqa: E402

# --cache: se il pacchetto c'e' gia' ed e' fatto con gli stessi file (nome, dimensione, data) e la
# stessa chiave non si rifa' (pacchetti statici medal_gen, rooms_gen, enemy_gen: ~1,6 GB, cambiano
# di rado); l'impronta dei file sta in <uscita.png>.src
#
# I record (cifratura + rilettura di controllo) si costruiscono in parallelo, al massimo 4 processi (variabile REC_WORKERS;
# RAM limitata e disco D: HDD): il risultato e' identico byte per byte a quello sequenziale, l'ordine dei file non cambia
# (Pool.imap restituisce in ordine). Prima: un processo solo, 78 s per i 460 MB del pacchetto generato.
WORKERS = max(1, min(int(os.environ.get('REC_WORKERS', '4')), (os.cpu_count() or 2) - 1))


def make_record(job):
    """(cartella, nome, chiave) -> record cifrato, riletto come quelli originali"""
    root, name, key = job
    plain = open(os.path.join(root, name), 'rb').read()
    rec = record(name.encode(), plain, key)
    # il record si rilegge come quelli originali
    assert bgad.decode(rec, bgad.parse(rec), key) == plain, name
    return rec, hashlib.sha1(plain).hexdigest(), len(plain)


def file_stamps(root):
    """sorted [(name with /, size, mtime_ns)] of the files under root. The stats come from the directory listing
    (stamp_cache.scan_tree: on Windows no extra system call per file; same size and mtime as os.stat), not one os.stat per
    file: the static packs list ~140k files at every build."""
    from stamp_cache import scan_tree
    return sorted((n, st.st_size, st.st_mtime_ns) for n, (_, st) in scan_tree(root).items())


def content_stamp(key, items):
    """Stamp of the CONTENT of a folder: sha1 over the key and, per file in name order, name|size|sha1(bytes). Unlike the mtime stamp it
    survives a re-copy of identical files (import_originals / robocopy give every file a new date), so a static pack is not rebuilt for it."""
    h = hashlib.sha1(b'content1|' + key)
    for name, size, digest in items:
        h.update(('%s|%d|%s\n' % (name, size, digest)).encode())
    return h.hexdigest()


def mtime_stamp(root, key, stamps=None):
    """first line of <uscita.png>.src: sha1 over the key and name|size|mtime_ns of every file, in name order"""
    h = hashlib.sha1(key)
    for name, size, mtime_ns in (file_stamps(root) if stamps is None else stamps):
        h.update(('%s|%d|%d\n' % (name, size, mtime_ns)).encode())
    return h.hexdigest()


def main():
    args = sys.argv[1:]
    if args[:1] == ['--stamp']:
        # build-resources.ps1 -Append: is raid_gen\files still as it was when the raid model stamp was saved?
        print(mtime_stamp(args[1], bytes.fromhex(args[2])))
        return
    cache = '--cache' in args
    if cache:
        args.remove('--cache')
    # --reuse: only the record reuse below (the generated pack: rebuilt at every build, its files' dates change; --cache would re-read
    # every file to compare the content)
    reuse_on = cache or '--reuse' in args
    if '--reuse' in args:
        args.remove('--reuse')
    root, key, out_data, out_index = args[0], bytes.fromhex(args[1]), args[2], args[3]
    stamps = file_stamps(root)
    files = [n for n, _, _ in stamps]
    stamp = mtime_stamp(root, key, stamps)
    src = out_index + '.src'
    # <uscita.png>.src: riga 1 = impronta con le date (veloce), riga 2 = impronta del contenuto (file piu' vecchi: assente)
    if cache and os.path.exists(out_data) and os.path.exists(out_index) and os.path.exists(src):
        old = open(src).read().split('\n')
        if old[0] == stamp:
            print("%d file invariati: %s gia' fatto" % (len(files), out_data))
            return
        if len(old) > 1 and old[1]:
            # date cambiate (file ricopiati) ma forse non il contenuto: si rileggono i file (molto meno che ricostruire il pacchetto)
            items = []
            for name in files:
                data = open(os.path.join(root, name), 'rb').read()
                items.append((name, len(data), hashlib.sha1(data).hexdigest()))
            if content_stamp(key, items) == old[1]:
                with open(src, 'w') as fh:
                    fh.write(stamp + '\n' + old[1])
                print("%d file con le date cambiate ma lo stesso contenuto: %s gia' fatto" % (len(files), out_data))
                return
    if os.path.exists(src):
        os.remove(src)

    offsets, pos, items = [], 0, []
    # sidecar <out_data>.rec (resource_cache.py): per record its length and the sha1 of its bytes, and the sha1 of its plain
    # content, so resource_delta.py neither re-reads nor decrypts this pack
    side_recs, side_plain = {}, {}
    # --cache, record reuse (13-12-2026: the generated pack, ~82k files, was rebuilt at every build because a few of its files
    # changed date, 135-376 s of opens): <uscita.png>.recmap = {name: [size, mtime_ns, offset, length, sha1 of the plain]} of the
    # pack on disk (tied to its key, size and mtime); a file with the same name, size and mtime takes its record bytes from the old
    # pack (one sequential file) instead of being read and encrypted again. A record depends only on name, bytes and key: the same.
    recmap_path = out_index + '.recmap'
    reuse, old_data = {}, None
    if reuse_on and os.path.exists(recmap_path) and os.path.exists(out_data):
        try:
            rm = json.load(open(recmap_path, encoding='utf-8'))
            dst = os.stat(out_data)
            if rm.get('key') == hashlib.sha1(key).hexdigest() and rm.get('data') == [dst.st_size, dst.st_mtime_ns]:
                by_stamp = {n: (s, m) for n, s, m in stamps}
                reuse = {n: v for n, v in rm['files'].items() if by_stamp.get(n) == (v[0], v[1])}
        except (OSError, ValueError, KeyError):
            reuse = {}
    if reuse:
        old_data = open(out_data, 'rb')
    recmap = {}
    jobs = [(root, name, key) for name in files if name not in reuse]
    fresh_names = [j[1] for j in jobs]
    sidecar = resource_cache.sidecar_path(out_data)
    if os.path.exists(sidecar):
        os.remove(sidecar)
    # scritto in un file temporaneo e poi rinominato: un pacchetto finito non cambia mai sul posto (le versioni di risorse lo
    # collegano con un hard link invece di copiarlo) e un build interrotto non lascia un pacchetto a meta' al posto di quello buono
    tmp_data, tmp_index = out_data + '.tmp', out_index + '.tmp'

    st_of = {n: (s, m) for n, s, m in stamps}

    def put(rec, digest, size, name):
        nonlocal pos
        offsets.append(pos)
        out.write(rec)
        raw = hashlib.sha1(rec).digest()
        side_recs[pos] = (len(rec), raw)
        side_plain[raw] = bytes.fromhex(digest)
        recmap[name] = [st_of[name][0], st_of[name][1], pos, len(rec), digest]
        pos += len(rec)
        items.append((name, size, digest))

    def emit(fresh):
        """every file in name order: its reused record from the old pack, or the next freshly built one"""
        for name in files:
            if name in reuse:
                v = reuse[name]
                old_data.seek(v[2])
                put(old_data.read(v[3]), v[4], v[0], name)
            else:
                rec, digest, size = next(fresh)
                put(rec, digest, size, name)
    with open(tmp_data, 'wb') as out:                   # scritto man mano: niente GB in memoria
        if WORKERS > 1 and len(jobs) > 64:
            with Pool(WORKERS) as pool:
                emit(iter(pool.imap(make_record, jobs, chunksize=16)))
        else:
            emit(make_record(job) for job in jobs)
    if old_data is not None:
        old_data.close()
    print('records: %d reused from the previous pack, %d built' % (len(reuse), len(fresh_names)))

    pool_names, name_offs = bytearray(), []
    for name in files:
        name_offs.append(len(pool_names))
        pool_names += name.encode() + b'\0'
    n = len(files)
    bgi = (b'\x89BGI' + struct.pack('<III', 3, 0, n) + struct.pack('<I', n)
           + struct.pack('<%dQ' % n, *offsets) + struct.pack('<%dI' % n, *range(n))
           + struct.pack('<%dI' % n, *name_offs) + bytes(pool_names) + b'\0' * 8)
    hdr = bgad.HDR.pack(b'BGAD', 2, 0, bgad.HDR.size, 1, 0, 0, len(bgi), len(bgi))
    with open(tmp_index, 'wb') as fh:
        fh.write(hdr + obfuscate_name(b'/', len(bgi)) + bgi)
    os.replace(tmp_data, out_data)
    os.replace(tmp_index, out_index)
    with open(src, 'w') as fh:
        fh.write(stamp + '\n' + content_stamp(key, items))
    resource_cache.write_sidecar(out_data, side_recs, side_plain)
    if reuse_on:
        dst = os.stat(out_data)
        tmp_map = recmap_path + '.tmp'
        with open(tmp_map, 'w', encoding='utf-8') as fh:
            json.dump({'key': hashlib.sha1(key).hexdigest(), 'data': [dst.st_size, dst.st_mtime_ns], 'files': recmap}, fh,
                      separators=(',', ':'))
        os.replace(tmp_map, recmap_path)
    elif os.path.exists(recmap_path):
        os.remove(recmap_path)              # a pack built without --cache: the map no longer describes it
    print('%d file, %d byte -> %s, %s' % (n, pos, out_data, out_index))


if __name__ == '__main__':
    main()
