import {pathToFileURL} from "node:url";
import path from "node:path";
import os from "node:os";
import fs from "node:fs/promises";
import {CATALOG_FOLDERS} from "../module/catalog-folders.mjs";

let compilePack;
try {
    ({compilePack} = await import("@foundryvtt/foundryvtt-cli"));
} catch {
    if (!process.env.FVTT_CLI) throw Error("Install npm dependencies or set FVTT_CLI to the official CLI index.mjs.");
    ({compilePack} = await import(pathToFileURL(process.env.FVTT_CLI)));
}
const requested = process.argv.slice(2);
const names = requested.length ? requested : ["catalog", "tables", "vehicles"];
if (names.some(name => !["catalog", "tables", "vehicles"].includes(name))) throw Error("Unknown pack name");
for (const name of names) {
    await fs.mkdir("packs", {recursive: true});
    if (name === "catalog") {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), "shinobi-catalog-"));
        try {
            const catalog = JSON.parse(await fs.readFile("data/catalog.json", "utf8"));
            for (const [type, [id, label]] of Object.entries(CATALOG_FOLDERS)) {
                if (!catalog.some(item => item.type === type)) continue;
                const folder = {_id: id, _key: `!folders!${id}`, name: label, type: "Item", folder: null, sorting: "a", color: null, flags: {}};
                await fs.writeFile(path.join(dir, `folder-${id}.json`), JSON.stringify(folder));
            }
            for (const item of catalog) {
                const folder = CATALOG_FOLDERS[item.type]?.[0];
                if (!folder) throw Error(`Missing catalog folder for ${item.type}`);
                await fs.writeFile(path.join(dir, `${item._id}.json`), JSON.stringify({...item, folder, _key: `!items!${item._id}`}));
            }
            const output = path.join(dir, "compiled");
            await compilePack(dir, output, {log: false});
            const destination = path.resolve(`packs/${name}`);
            await fs.mkdir(destination, {recursive: true});
            for (const file of await fs.readdir(destination)) {
                if (/^(?:CURRENT|LOCK|LOG(?:\.old)?|MANIFEST-\d+|\d+\.(?:ldb|log))$/.test(file)) await fs.unlink(path.join(destination, file));
            }
            for (const file of await fs.readdir(output)) await fs.copyFile(path.join(output, file), path.join(destination, file));
        } finally {
            await fs.rm(dir, {recursive: true, force: true});
        }
    } else await compilePack(path.resolve(`packs/_source/${name}`), path.resolve(`packs/${name}`), {log: false});
    console.log(`Packed ${name}`);
}
