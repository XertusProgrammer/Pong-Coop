import os from 'node:os';

function isPrivateIPv4(address) {
  const octets = address.split('.').map(Number);
  return octets.length === 4 && (
    octets[0] === 10 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168)
  );
}

export function getLanAddress(networkInterfaces = os.networkInterfaces()) {
  const candidates = [];
  for (const [interfaceName, addresses] of Object.entries(networkInterfaces)) {
    for (const entry of addresses || []) {
      if (entry.family !== 'IPv4' || entry.internal || !isPrivateIPv4(entry.address)) continue;
      const wirelessPriority = /wi-?fi|wlan|wireless/i.test(interfaceName) ? 0 : 1;
      candidates.push({ address: entry.address, priority: wirelessPriority });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.address || '127.0.0.1';
}
