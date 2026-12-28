const REASONS = {400: 'broken', 410: 'expired', 413: 'large'};

const fail = reason => Object.assign(new Error(reason), {reason});

// action è 'seal' per cifrare, 'open' per decifrare.
export async function callServer(action, exp, bytes) {
  try {
    const response = await fetch(`/api/note?${new URLSearchParams({action, exp})}`, {method: 'POST', body: bytes});
    const isNote = response.headers.get('content-type') === 'application/octet-stream';
    if (response.ok && isNote) return new Uint8Array(await response.arrayBuffer());
    throw fail(REASONS[response.status] ?? 'offline');
  } catch (error) {
    throw error.reason ? error : fail('offline');
  }
}
