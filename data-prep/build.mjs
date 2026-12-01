// Pripravi obrise za nove načine igre iz izvornih podatkov.
// Zagon (Windows, macOS, Linux): cd data-prep && npm install && npm run build
//
// Izvorne datoteke (niso v repozitoriju) shrani v data-prep/raw/:
//   Natural Earth (javna domena), github.com/nvkelso/natural-earth-vector/tree/master/geojson
//     ne_10m_lakes.geojson, ne_10m_land.geojson,
//     ne_10m_rivers_lake_centerlines.geojson, ne_10m_rivers_europe.geojson
//   GMBA Mountain Inventory v2 (CC BY 4.0), earthenv.org/mountains, "Standard extent - All layers"
//     razpakirano v raw/gmba/ (datoteka .shp)
import { existsSync, readdirSync } from "node:fs";
import mapshaper from "mapshaper";

const RAW = "raw";
const OUT = "../backend/src/data";
const EUROPE = "-12,34,65,72";

const run = async (label, commands) => {
  console.log(`\n== ${label}`);
  await mapshaper.runCommands(commands.replace(/\s+/g, " ").trim());
};

await run("Jezera", `
  -i lakes.csv -points x=lng y=lat -o ${RAW}/lakes-pts.geojson`);
await run("Jezera", `
  -i ${RAW}/ne_10m_lakes.geojson -filter-fields name
  -join ${RAW}/lakes-pts.geojson -filter 'questionId != null'
  -simplify 30% keep-shapes -o ${OUT}/lakes.geojson precision=0.001`);

await run("Otoki", `
  -i islands.csv -points x=lng y=lat -o ${RAW}/islands-pts.geojson`);
await run("Otoki", `
  -i ${RAW}/ne_10m_land.geojson -explode
  -join ${RAW}/islands-pts.geojson -filter 'questionId != null'
  -simplify 10% keep-shapes -o ${OUT}/islands.geojson precision=0.001`);

await run("Reke", `
  -i ${RAW}/ne_10m_rivers_lake_centerlines.geojson ${RAW}/ne_10m_rivers_europe.geojson combine-files
  -filter-fields name -merge-layers force -clip bbox=${EUROPE}
  -filter '!(name == "Ljubljanica" && this.bounds[0] > 15)'
  -join rivers.csv keys=name,name field-types=questionId:number -filter 'questionId != null'
  -simplify 30% keep-shapes -o ${OUT}/rivers.geojson precision=0.001`);

const gmbaDir = `${RAW}/gmba`;
const gmba = existsSync(gmbaDir) && readdirSync(gmbaDir).find((file) => file.endsWith(".shp"));
if (!gmba) {
  console.log(`\n== Gorovja preskočena: v ${gmbaDir}/ ni datoteke .shp`);
} else {
  await run("Imena gorovij (za preverjanje mountains.csv)", `
    -i "${gmbaDir}/${gmba}" -clip bbox=${EUROPE} -filter-fields MapName
    -o ${RAW}/gmba-names.csv format=csv`);
  await run("Gorovja", `
    -i "${gmbaDir}/${gmba}" -clip bbox=${EUROPE} -filter-fields MapName
    -join mountains.csv keys=MapName,MapName field-types=questionId:number -filter 'questionId != null'
    -simplify 5% keep-shapes -o ${OUT}/mountains.geojson precision=0.001`);
}
