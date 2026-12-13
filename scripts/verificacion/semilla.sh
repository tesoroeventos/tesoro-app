#!/usr/bin/env bash
# Levanta el servidor con datos de prueba en /tmp/verif
set -e
rm -rf /tmp/verif && mkdir -p /tmp/verif
cd /home/claude/tesoro-app
export DB_PATH=/tmp/verif/t.db ARCHIVOS_DIR=/tmp/verif/a BACKUP_DIR=/tmp/verif/b PORT=3998
CLAVE=clave-matias node scripts/crear-admin.js matias "Matias" >/dev/null
nohup node src/server.js > /tmp/verif/server.log 2>&1 &
sleep 1.5
U=http://localhost:3998/api
TA=$(curl -s -XPOST $U/ingreso/admin -H 'Content-Type: application/json' -d '{"usuario":"matias","clave":"clave-matias"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
H="Authorization: Bearer $TA"; J='Content-Type: application/json'
curl -s -XPUT $U/ajustes/pin -H "$H" -H "$J" -d '{"pin":"1234"}'
p() { curl -s -XPOST $U/personas -H "$H" -H "$J" -d "$1" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])'; }
NICO=$(p '{"nombre":"Nico","tarifa":30000,"telefono":"5493487000001"}')
LEAN=$(p '{"nombre":"Lean","tarifa":30000}')
FACU=$(p '{"nombre":"Facu","tarifa":30000}')
AUG=$(p '{"nombre":"Augusto","tarifa":30000}')
MAT=$(p '{"nombre":"Matias","es_socio":1}')
LUC=$(p '{"nombre":"Lucas","es_socio":1}')
e() { curl -s -XPOST $U/eventos -H "$H" -H "$J" -d "$1" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])'; }
E1=$(e "{\"fecha\":\"2027-01-15\",\"estado\":\"Confirmado\",\"tipo\":\"Casamiento\",\"cliente\":\"Lucía y Martín\",\"lugar\":\"Salón Edelweiss\",\"servicio\":\"Sonido, luces y DJ\",\"vehiculo\":\"Trafic\",\"observaciones\":\"Entrar por el portón de atrás. Armado desde las 16 h.\",\"monto\":900000,\"personal\":[{\"persona_id\":$NICO},{\"persona_id\":$LEAN,\"monto\":45000},{\"persona_id\":$MAT}]}")
e "{\"fecha\":\"2027-01-16\",\"estado\":\"Pendiente\",\"tipo\":\"Cumpleaños de 15\",\"lugar\":\"Quinta en Escobar\",\"servicio\":\"Sonido y pantalla LED\",\"personal\":[{\"persona_id\":$NICO},{\"persona_id\":$FACU}]}" >/dev/null
e "{\"fecha\":\"2027-01-16\",\"estado\":\"Tentativo\",\"tipo\":\"Fiesta de empresa\",\"lugar\":\"Parque industrial, Campana\",\"servicio\":\"Sonido\",\"monto\":400000,\"personal\":[{\"persona_id\":$AUG},{\"persona_id\":$LUC}]}" >/dev/null
e "{\"fecha\":\"2027-01-17\",\"estado\":\"Cancelado\",\"tipo\":\"Bautismo\",\"lugar\":\"Salón Edelweiss\",\"servicio\":\"DJ\",\"personal\":[]}" >/dev/null
printf '%%PDF-1.4 rider' > /tmp/verif/rider.pdf
curl -s -XPUT $U/eventos/$E1/rider -H "$H" -F "archivo=@/tmp/verif/rider.pdf;type=application/pdf;filename=rider-casamiento.pdf"
echo "listo E1=$E1"
