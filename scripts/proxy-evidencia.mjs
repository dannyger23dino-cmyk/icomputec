/* Proxy mínimo: publica el preview local (5175) con el dominio del sitio,
   solo para las capturas de evidencia. Usa https si hay certificado. */

import { createServer as crearHttp, request } from "node:http";
import { createServer as crearHttps } from "node:https";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ORIGEN = { host: "127.0.0.1", port: 5175 };
const CERT = join(process.env.TEMP ?? "", "evidencia-cert");

function atender(req, res) {
  const prox = request(
    { ...ORIGEN, method: req.method, path: req.url, headers: { ...req.headers, host: "127.0.0.1:5175" } },
    (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    },
  );
  prox.on("error", () => {
    res.writeHead(502);
    res.end("sin preview");
  });
  req.pipe(prox);
}

const conCert = existsSync(join(CERT, "cert.pem"));
const servidor = conCert
  ? crearHttps({ cert: readFileSync(join(CERT, "cert.pem")), key: readFileSync(join(CERT, "key.pem")) }, atender)
  : crearHttp(atender);

servidor.listen(conCert ? 443 : 80, "127.0.0.1", () =>
  console.log(conCert ? "proxy https://127.0.0.1:443" : "proxy http://127.0.0.1:80"),
);
