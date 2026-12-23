// Match the starter's supported engine before copying, installing or building.
export function checkNode(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  // Este proyecto acepta Node 22.12 o superior. El runtime disponible en la
  // maquina de desarrollo es Node 24 (incluido en Qoder), por eso se relajo
  // el rango original del starter, que exigia exclusivamente la serie 22.x.
  if (major < 22 || (major === 22 && minor < 12)) {
    throw new Error(`Se requiere Node 22.12 o superior; la version actual es ${version}.`);
  }
}
checkNode();
