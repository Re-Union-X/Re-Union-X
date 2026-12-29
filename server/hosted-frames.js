'use strict';
// An association belongs to one local Photon socket. It is never a network target.
module.exports = function attach(stream, receive) {
  const valid = (id, size) => Number.isInteger(id) && id > 0 && id <= 65535 && size > 0 && size <= 65507;
  let rest = Buffer.alloc(0);
  stream.on('data', chunk => {
    rest = rest.length ? Buffer.concat([rest, chunk]) : chunk;
    while (rest.length >= 4) {
      const id = rest.readUInt16BE(0), size = rest.readUInt16BE(2);
      if (!valid(id, size)) return stream.destroy();
      if (rest.length < size + 4) return;
      const packet = rest.subarray(4, 4 + size);
      rest = rest.subarray(4 + size);
      receive(id, packet);
    }
  });
  return (id, packet) => {
    if (!valid(id, packet.length)) throw new RangeError('Invalid game datagram');
    if (stream.destroyed || stream.writableEnded) return;
    if (stream.writableLength > 1024 * 1024) return stream.destroy();
    const head = Buffer.alloc(4);
    head.writeUInt16BE(id);
    head.writeUInt16BE(packet.length, 2);
    stream.write(Buffer.concat([head, packet]));
  };
};
