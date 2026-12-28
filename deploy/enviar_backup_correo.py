#!/usr/bin/env python3
"""Envia el backup cifrado por Gmail (SMTP + contraseña de aplicación).
Las credenciales vienen del entorno (cargadas desde .env por backup-db.sh)."""
import os
import smtplib
import sys
from email.message import EmailMessage


def main():
    if len(sys.argv) != 3:
        print("uso: enviar_backup_correo.py <archivo> <marca>", file=sys.stderr)
        sys.exit(1)

    archivo, marca = sys.argv[1], sys.argv[2]
    remitente = os.environ["GMAIL_FROM"]
    destino = os.environ["GMAIL_TO"]
    clave_app = os.environ["GMAIL_APP_PASSWORD"]

    msg = EmailMessage()
    msg["Subject"] = f"Backup Bodega Kelly {marca}"
    msg["From"] = remitente
    msg["To"] = destino
    msg.set_content(
        "Backup semanal cifrado de la base de datos de Bodega Kelly.\n\n"
        "Para descifrarlo (te pedira la contraseña de cifrado que tienes en tu .env):\n"
        f"  openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 "
        f"-in {os.path.basename(archivo)} -out bodega_kelly_{marca}.sql.gz\n"
    )

    with open(archivo, "rb") as f:
        datos = f.read()
    msg.add_attachment(
        datos, maintype="application", subtype="octet-stream",
        filename=os.path.basename(archivo),
    )

    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as smtp:
        smtp.login(remitente, clave_app)
        smtp.send_message(msg)


if __name__ == "__main__":
    main()
