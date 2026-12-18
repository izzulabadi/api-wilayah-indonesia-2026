const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const apiDir = path.join(root, 'api');
const wilayahSqlPath = process.argv[2] || '/tmp/cahyadsn/wilayah.sql';
const kodeposSqlPath = process.argv[3] || '/tmp/cahyadsn/wilayah_kodepos.sql';

function parseSqlPairs(sqlContent) {
  const pairs = [];
  const regex = /\('((?:[^'\\]|\\.|'')*)',\s*(?:'((?:[^'\\]|\\.|'')*)'|NULL)\)/g;
  let match;
  while ((match = regex.exec(sqlContent)) !== null) {
    const k = match[1].replace(/\\'/g, "'").replace(/''/g, "'").trim();
    const v = match[2] !== undefined ? match[2].replace(/\\'/g, "'").replace(/''/g, "'").trim() : null;
    pairs.push([k, v]);
  }
  return pairs;
}

function resetDir(dirPath) {
  fs.rmSync(dirPath, { recursive: true, force: true });
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data));
}

function main() {
  const wilayahSql = fs.readFileSync(wilayahSqlPath, 'utf8');
  const kodeposSql = fs.readFileSync(kodeposSqlPath, 'utf8');

  const kodeposMap = new Map();
  for (const [kode, kodepos] of parseSqlPairs(kodeposSql)) {
    if (kode && kodepos) {
      kodeposMap.set(kode, kodepos);
    }
  }

  const provinces = [];
  const regencies = [];
  const districts = [];
  const villages = [];

  const regenciesByProv = new Map();
  const districtsByReg = new Map();
  const villagesByDist = new Map();

  for (const [kode, nama] of parseSqlPairs(wilayahSql)) {
    if (!kode || !nama) continue;
    const parts = kode.split('.');

    if (parts.length === 1) {
      provinces.push({ id: kode, name: nama });
    } else if (parts.length === 2) {
      const provinceId = parts[0];
      const item = { id: kode, provinceId, name: nama };
      regencies.push(item);
      if (!regenciesByProv.has(provinceId)) regenciesByProv.set(provinceId, []);
      regenciesByProv.get(provinceId).push(item);
    } else if (parts.length === 3) {
      const regencyId = `${parts[0]}.${parts[1]}`;
      const item = { id: kode, regencyId, name: nama };
      districts.push(item);
      if (!districtsByReg.has(regencyId)) districtsByReg.set(regencyId, []);
      districtsByReg.get(regencyId).push(item);
    } else if (parts.length === 4) {
      const districtId = `${parts[0]}.${parts[1]}.${parts[2]}`;
      const postalCode = kodeposMap.get(kode) || null;
      const item = { id: kode, districtId, name: nama, postal_code: postalCode };
      villages.push(item);
      if (!villagesByDist.has(districtId)) villagesByDist.set(districtId, []);
      villagesByDist.get(districtId).push(item);
    }
  }

  resetDir(path.join(apiDir, 'regencies'));
  resetDir(path.join(apiDir, 'districts'));
  resetDir(path.join(apiDir, 'villages'));

  writeJson(path.join(apiDir, 'provinces.json'), provinces);
  writeJson(path.join(apiDir, 'regencies.json'), regencies);
  writeJson(path.join(apiDir, 'districts.json'), districts);
  writeJson(path.join(apiDir, 'villages.json'), villages);
  writeJson(
    path.join(apiDir, 'cities.json'),
    regencies.map((r) => r.name)
  );

  for (const [provId, list] of regenciesByProv.entries()) {
    writeJson(path.join(apiDir, 'regencies', `${provId}.json`), list);
  }
  for (const [regId, list] of districtsByReg.entries()) {
    writeJson(path.join(apiDir, 'districts', `${regId}.json`), list);
  }
  for (const [distId, list] of villagesByDist.entries()) {
    writeJson(path.join(apiDir, 'villages', `${distId}.json`), list);
  }

  const withPostal = villages.filter((v) => Boolean(v.postal_code)).length;
  console.log({
    provinces: provinces.length,
    regencies: regencies.length,
    districts: districts.length,
    villages: villages.length,
    villagesWithPostalCode: withPostal,
  });
}

main();
