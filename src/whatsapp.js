export function crearClienteWhatsApp({ instance, token, fetch = globalThis.fetch }) {
  return {
    async enviar(telefono, texto) {
      const res = await fetch(`https://api.ultramsg.com/${instance}/messages/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token, to: telefono, body: texto }).toString(),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`UltraMsg respondió ${res.status}`);
      const datos = await res.json().catch(() => ({}));
      if (datos?.error) throw new Error(`UltraMsg: ${typeof datos.error === 'string' ? datos.error : JSON.stringify(datos.error)}`);
    },
  };
}
