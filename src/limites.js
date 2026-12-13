// Frena intentos de ingreso: 10 fallidos por IP o 100 en total cada 15 minutos.
export function crearLimitador({ porIp = 10, total = 100, ventanaMs = 15 * 60 * 1000, ahora = () => Date.now() } = {}) {
  const fallos = new Map();
  let globales = [];
  const limpiar = (lista) => lista.filter((t) => ahora() - t < ventanaMs);
  return {
    bloqueado(ip) {
      globales = limpiar(globales);
      const propios = limpiar(fallos.get(ip) || []);
      fallos.set(ip, propios);
      return propios.length >= porIp || globales.length >= total;
    },
    fallo(ip) {
      fallos.set(ip, [...limpiar(fallos.get(ip) || []), ahora()]);
      globales.push(ahora());
    },
    exito(ip) { fallos.delete(ip); },
  };
}
