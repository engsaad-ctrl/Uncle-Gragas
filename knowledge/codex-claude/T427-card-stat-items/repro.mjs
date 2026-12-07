import { pathToFileURL } from 'node:url';
const { adaptItems } = await import(pathToFileURL(process.argv[2] + '/app/augmentTree.js').href);
const me = { damage: 'physical', frontline: false };
console.log('soft over counter:', JSON.stringify(adaptItems(["Berserker's Greaves", 'Bloodthirster', 'Infinity Edge', "Death's Dance", 'The Collector', "Lord Dominik's Regards"], me, { tanks: 3, cc: 0 }, [{ card: 'x', items: ["Youmuu's Ghostblade"], soft: true }]).items));
console.log('MR vs LDR:', JSON.stringify(adaptItems(["Berserker's Greaves", 'Bloodthirster', 'Infinity Edge', "Lord Dominik's Regards", "Death's Dance", 'The Collector'], me, { tanks: 3, cc: 0, healers: 2 }, []).items));
console.log('IE twice:', JSON.stringify(adaptItems(["Berserker's Greaves", 'Infinity Edge', 'Infinity Edge', 'Bloodthirster', "Death's Dance", 'The Collector'], me, undefined, []).items));
