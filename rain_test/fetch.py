"""Daily weather for five Punjab towns from NASA POWER (MERRA-2), 20 September to 10 December, 2001 to 2025. Writes rain.csv."""
import csv, json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
TOWNS = {'Ludhiana': (30.90, 75.86), 'Amritsar': (31.63, 74.87), 'Bathinda': (30.21, 74.95), 'Patiala': (30.34, 76.39), 'Firozpur': (30.93, 74.61)}
VARS = ['PRECTOTCORR', 'RH2M', 'PS', 'T2M']
def get(item, start=2001, end=2025):
    name, (lat, lon) = item
    url = f'https://power.larc.nasa.gov/api/temporal/daily/point?parameters={",".join(VARS)}&community=AG&longitude={lon}&latitude={lat}&start={start}0101&end={end}1231&format=JSON'
    with urllib.request.urlopen(url, timeout=100) as r: p = json.load(r)['properties']['parameter']
    return [[name, d, *(p[v][d] for v in VARS)] for d in p[VARS[0]] if '0920' <= d[4:] <= '1210']
if __name__ == '__main__':
    with ThreadPoolExecutor(5) as ex: rows = [r for part in ex.map(get, TOWNS.items()) for r in part]
    with open(os.path.join(os.path.dirname(__file__), 'rain.csv'), 'w', newline='') as f: csv.writer(f).writerows([['town', 'date', 'rain_mm', 'humidity', 'pressure', 'temp'], *rows])
    print(len(rows), 'rows,', sum(-999 in r for r in rows), 'with missing values')
