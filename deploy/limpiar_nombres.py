#!/usr/bin/env python3
"""
Limpia producto_variantes.nombre cuando repite (en cualquier orden) las
palabras del nombre de su plantilla (producto_base.nombre_base), dejando
solo lo que realmente distingue a esa variante (ej. "Sixpack", "Pote").

Uso:
  1) Exporta los datos desde mysql (ver instrucciones que te dio Claude).
  2) python3 limpiar_nombres.py nombres_a_revisar.tsv
  3) Revisa deploy/nombres_revision.csv
  4) Si todo se ve bien, corre deploy/fixes_nombres.sql contra tu base de datos.
"""
import sys
import re
import csv
import unicodedata
import os

def normalizar(palabra: str) -> str:
    w = unicodedata.normalize('NFKD', palabra)
    w = ''.join(c for c in w if not unicodedata.combining(c))
    w = w.lower()
    # ignora signos de puntuación al comparar (Ahoy! vs Ahoy, Bell's vs Bells)
    w = re.sub(r"[^a-z0-9]", '', w)
    return w

def tokenizar(texto: str):
    texto = texto.replace('-', ' ')
    return [t for t in re.split(r'\s+', texto.strip()) if t]

def quitar_palabras_duplicadas(nombre: str, plantilla: str) -> str:
    tokens_nombre = tokenizar(nombre)
    tokens_plantilla = tokenizar(plantilla)
    # tokens que son puro signo de puntuación (ej. '&', '/') normalizan a vacío;
    # los dejamos pasar tal cual, sin usarlos para emparejar, para no cruzar
    # símbolos sueltos que no tienen nada que ver entre sí
    disponibles = [normalizar(t) for t in tokens_plantilla if normalizar(t)]
    resultado = []
    for tok in tokens_nombre:
        n = normalizar(tok)
        if not n:
            # símbolo suelto (&, /, etc.) sin ninguna palabra alrededor que lo
            # acompañe ya no aporta nada por sí solo, así que no lo repetimos
            continue
        elif n in disponibles:
            disponibles.remove(n)
        else:
            resultado.append(tok)
    return ' '.join(resultado).strip()

def escapar_sql(valor: str) -> str:
    return valor.replace('\\', '\\\\').replace("'", "\\'")

def main():
    if len(sys.argv) != 2:
        print("Uso: python3 limpiar_nombres.py archivo.tsv")
        sys.exit(1)

    entrada = sys.argv[1]
    carpeta = os.path.dirname(os.path.abspath(__file__))
    salida_csv = os.path.join(carpeta, 'nombres_revision.csv')
    salida_sql = os.path.join(carpeta, 'fixes_nombres.sql')

    cambios = []
    sin_cambio = 0

    with open(entrada, 'r', encoding='utf-8') as f:
        for linea in f:
            partes = linea.rstrip('\n').split('\t')
            if len(partes) != 3:
                continue
            id_, plantilla, nombre = partes
            nuevo = quitar_palabras_duplicadas(nombre, plantilla)
            if nuevo != nombre:
                cambios.append((id_, plantilla, nombre, nuevo))
            else:
                sin_cambio += 1

    with open(salida_csv, 'w', encoding='utf-8', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['id', 'plantilla', 'nombre_actual', 'nombre_nuevo'])
        for fila in cambios:
            writer.writerow(fila)

    with open(salida_sql, 'w', encoding='utf-8') as f:
        f.write('-- Generado por limpiar_nombres.py -- revisa nombres_revision.csv antes de correr esto\n')
        for id_, plantilla, nombre, nuevo in cambios:
            f.write(
                f"UPDATE producto_variantes SET nombre = '{escapar_sql(nuevo)}' "
                f"WHERE id = {int(id_)};\n"
            )

    print(f"Filas sin cambio: {sin_cambio}")
    print(f"Filas que cambiarían: {len(cambios)}")
    print(f"Revisa: {salida_csv}")
    print(f"Cuando confirmes, corre: {salida_sql}")

if __name__ == '__main__':
    main()
