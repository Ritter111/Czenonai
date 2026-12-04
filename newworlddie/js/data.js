// NewWorldDie — game data (items, recipes, races, classes, regions, quests)

export const ITEMS = {
  stick:    { n: 'กิ่งไม้', d: 'กิ่งไม้แห้งที่หล่นตามพื้น ใช้ทำเครื่องมือชิ้นแรก', ic: 'stick', c: '#a0703a' },
  pebble:   { n: 'ก้อนหินเล็ก', d: 'หินก้อนเล็กตามพื้นหญ้า ใช้ทำเครื่องมือหิน', ic: 'pebble', c: '#9aa0a6' },
  wood:     { n: 'ไม้ซุง', d: 'ได้จากการตัดต้นไม้ด้วยขวาน วัตถุดิบหลักของสิ่งก่อสร้าง', ic: 'log', c: '#8a5a2b' },
  stone:    { n: 'หิน', d: 'ได้จากการทุบหินก้อนใหญ่ด้วยอีเต้อ', ic: 'rock', c: '#8d949b' },
  fiber:    { n: 'เส้นใย', d: 'ได้จากพงหญ้าสูง ใช้มัดเครื่องมือและทอผ้า', ic: 'fiber', c: '#9bc45a' },
  berry:    { n: 'เบอร์รี่ป่า', d: 'กินได้ทันที (+10 ความอิ่ม) หรือนำไปทำแยม', ic: 'berry', c: '#d8344c', food: { hunger: 10, hp: 2 } },
  meat:     { n: 'เนื้อดิบ', d: 'ได้จากหมูป่า ควรย่างที่กองไฟก่อนกิน', ic: 'meat', c: '#d86a6a', food: { hunger: 6, hp: -4 } },
  steak:    { n: 'สเต๊กย่าง', d: 'อาหารอิ่มท้อง (+35 ความอิ่ม, +15 HP)', ic: 'steak', c: '#9b4a22', food: { hunger: 35, hp: 15 } },
  jam:      { n: 'แยมเบอร์รี่', d: 'หวานสดชื่น (+20 ความอิ่ม, ฟื้นสตามินาเต็ม)', ic: 'jar', c: '#c0304a', food: { hunger: 20, hp: 5, sta: 100 } },
  stew:     { n: 'สตูว์ป่า', d: 'อาหารชั้นดี (+60 ความอิ่ม, +40 HP, ฟื้นฟู HP 30 วิ)', ic: 'bowl', c: '#c27b2c', food: { hunger: 60, hp: 40, regen: 30 } },
  bread:    { n: 'ขนมปังโฮมเมด', d: 'ผลผลิตจากไร่ข้าวสาลีในอาณาเขต (+30 ความอิ่ม)', ic: 'bread', c: '#d9a45a', food: { hunger: 30, hp: 10 } },
  herb:     { n: 'ดอกไม้สมุนไพร', d: 'พบในทุ่งดอกไม้สีเหลือง ใช้ทำยาฟื้นฟู', ic: 'flower', c: '#f2c230' },
  potion:   { n: 'ยาฟื้นฟู', d: 'ฟื้นฟู 60 HP ทันที', ic: 'potion', c: '#e0436b', food: { hp: 60 } },
  gel:      { n: 'เจลสไลม์', d: 'ดรอปจากสไลม์ ใช้เป็นตัวประสานยาและกาว', ic: 'gel', c: '#57d37b' },
  hide:     { n: 'หนังสัตว์', d: 'ได้จากหมูป่า ใช้ทำเต็นท์และพรม', ic: 'hide', c: '#b07a45' },
  mushroom: { n: 'เห็ดเรืองแสง', d: 'พบในบึงตะไคร่ ใช้ทำสตูว์และยา', ic: 'mushroom', c: '#7ad0c8' },
  moonleaf: { n: 'ใบจันทรา', d: 'พุ่มไม้เรืองแสงในป่าแสงจันทรา วัตถุดิบเวทมนตร์', ic: 'leaf', c: '#8fb8ff' },
  copper:   { n: 'แร่ทองแดง', d: 'ขุดได้จากหินแร่ในหุบผาสีชาด', ic: 'ore', c: '#d9824a' },
  crystal:  { n: 'ผลึกน้ำแข็ง', d: 'ผลึกจากที่ราบสูงน้ำแข็ง เย็นยะเยือกตลอดกาล', ic: 'crystal', c: '#8fe3ff' },
  bone:     { n: 'กระดูก', d: 'ดรอปจากโครงกระดูกที่เดินเพ่นพ่านยามค่ำคืน', ic: 'bone', c: '#e9e2cf' },
  fragment: { n: 'เศษโลกเก่า', d: 'ชิ้นส่วนของโลกที่ตายแล้ว พบในรอยแยกมิติ ใช้ตีอาวุธขั้นสูงและสร้างสิ่งก่อสร้างพิเศษ', ic: 'shard', c: '#b78cff' },
  plank:    { n: 'ไม้แปรรูป', d: 'ไม้ซุงที่ผ่านโต๊ะช่างแล้ว ใช้สร้างบ้านและเฟอร์นิเจอร์', ic: 'plank', c: '#c48b4f' },
  brick:    { n: 'อิฐหิน', d: 'หินที่ตัดเป็นก้อน ใช้สร้างอาคารแข็งแรง', ic: 'brick', c: '#a9a29a' },
  cloth:    { n: 'ผ้าทอ', d: 'ทอจากเส้นใย ใช้ทำพรม เตียง และธง', ic: 'cloth', c: '#e7d7b4' },
  // tools (owned flags)
  axe:      { n: 'ขวานหิน', d: 'ตัดต้นไม้ได้ (เครื่องมือ — ใช้อัตโนมัติเมื่อเข้าใกล้ต้นไม้)', ic: 'axe', c: '#9aa0a6', tool: 'axe', tier: 1 },
  pick:     { n: 'อีเต้อหิน', d: 'ขุดหินได้ (เครื่องมือ — ใช้อัตโนมัติเมื่อเข้าใกล้หิน)', ic: 'pick', c: '#9aa0a6', tool: 'pick', tier: 1 },
  axe2:     { n: 'ขวานทองแดง', d: 'ตัดไม้เร็วขึ้น 2 เท่า', ic: 'axe', c: '#d9824a', tool: 'axe', tier: 2 },
  pick2:    { n: 'อีเต้อทองแดง', d: 'ขุดได้เร็วขึ้น และขุดผลึกน้ำแข็งได้', ic: 'pick', c: '#d9824a', tool: 'pick', tier: 2 },
};

// Placeable buildings/furniture. model = name in build.glb (or 'proc:*' procedural). h = target height in world units
export const PLACE = {
  campfire:  { n: 'กองไฟ', model: 'proc:campfire', h: 1, r: 1.1, terr: false, kind: 'station', d: 'ย่างอาหาร ให้แสงสว่างและความอบอุ่นยามค่ำคืน' },
  workbench: { n: 'โต๊ะช่าง', model: 'proc:workbench', h: 1.3, r: 1.4, terr: false, kind: 'station', d: 'ปลดล็อกสูตรคราฟต์ขั้นสูง: ไม้แปรรูป อิฐ ผ้าทอ และอัปเกรดอาวุธ' },
  tent:      { n: 'เต็นท์พักแรม', model: 'tent', h: 2.4, r: 1.8, terr: false, kind: 'bed', d: 'นอนหลับข้ามคืน และตั้งเป็นจุดเกิดใหม่' },
  flag:      { n: 'ธงอาณาเขต', model: 'flag_blue', h: 3.2, r: 0.6, terr: false, kind: 'flag', d: 'ปักธงเพื่อประกาศอาณาเขตรัศมี 24 เมตร สิ่งก่อสร้างหลักต้องอยู่ในอาณาเขต' },
  house:     { n: 'บ้านไม้หลังเล็ก', model: 'building_home_A_blue', h: 5.2, r: 3.6, terr: true, kind: 'house', d: 'บ้านที่เข้าไปข้างในได้ ตกแต่งเฟอร์นิเจอร์ วางเตียงเพื่อนอนและตั้งจุดเกิด' },
  house2:    { n: 'บ้านสองชั้น', model: 'building_home_B_yellow', h: 6.4, r: 3.9, terr: true, kind: 'house', d: 'บ้านหลังใหญ่ เพิ่มคะแนนอาณาเขตมาก' },
  well:      { n: 'บ่อน้ำ', model: 'building_well_blue', h: 3.2, r: 1.7, terr: true, kind: 'deco', pts: 2, d: 'ในอาณาเขตจะฟื้นฟู HP เร็วขึ้น' },
  lumbermill:{ n: 'โรงเลื่อย', model: 'building_lumbermill_green', h: 5, r: 3.6, terr: true, kind: 'prod', prod: { wood: 1 }, every: 45, d: 'ผลิตไม้ซุงอัตโนมัติทุก 45 วินาที (เก็บได้สูงสุด 20)' },
  mine:      { n: 'เหมืองหิน', model: 'building_mine_red', h: 4.6, r: 3.6, terr: true, kind: 'prod', prod: { stone: 1, copper: 0.25 }, every: 50, d: 'ผลิตหินและมีโอกาสได้แร่ทองแดง' },
  grain:     { n: 'ไร่ข้าวสาลี', model: 'building_grain', h: 1.8, r: 3.6, terr: true, kind: 'prod', prod: { bread: 1 }, every: 90, d: 'ผลิตขนมปังโฮมเมดทุก 90 วินาที' },
  windmill:  { n: 'กังหันลม', model: 'building_windmill_blue', h: 7.5, r: 3.4, terr: true, kind: 'deco', pts: 4, d: 'สัญลักษณ์ของดินแดนที่รุ่งเรือง (+4 คะแนนอาณาเขต)' },
  tower:     { n: 'หอสังเกตการณ์', model: 'building_tower_A_blue', h: 7.5, r: 2.6, terr: true, kind: 'deco', pts: 4, d: 'ป้องกันโครงกระดูกไม่ให้เกิดในอาณาเขตยามค่ำคืน' },
  fence:     { n: 'รั้วไม้', model: 'fence_wood_straight', h: 1.2, r: 0.8, terr: true, kind: 'deco', pts: 0.2, d: 'รั้วตกแต่ง' },
  barrel:    { n: 'ถังไม้', model: 'barrel', h: 1.1, r: 0.6, terr: false, kind: 'deco', pts: 0.2, d: 'ของตกแต่ง' },
  crate:     { n: 'ลังไม้', model: 'crate_A_big', h: 1.1, r: 0.8, terr: false, kind: 'deco', pts: 0.2, d: 'ของตกแต่ง' },
  // interior furniture
  bed:       { n: 'เตียงนอน', model: 'bed_single_A', h: 1.0, r: 1.2, terr: false, kind: 'bed', inside: true, d: 'นอนหลับข้ามคืน ตั้งเป็นจุดเกิดใหม่ (+3 คะแนนอาณาเขต)', pts: 3 },
  table:     { n: 'โต๊ะไม้', model: 'table_medium', h: 0.95, r: 1.0, terr: false, kind: 'deco', inside: true, pts: 1, d: 'เฟอร์นิเจอร์' },
  chair:     { n: 'เก้าอี้ไม้', model: 'chair_A_wood', h: 1.1, r: 0.5, terr: false, kind: 'deco', inside: true, pts: 0.5, d: 'เฟอร์นิเจอร์' },
  shelf:     { n: 'ชั้นวางหนังสือ', model: 'shelf_B_large_decorated', h: 2.2, r: 0.8, terr: false, kind: 'deco', inside: true, pts: 1.5, d: 'เฟอร์นิเจอร์' },
  lamp:      { n: 'โคมไฟตั้งพื้น', model: 'lamp_standing', h: 1.9, r: 0.4, terr: false, kind: 'deco', inside: true, pts: 1, d: 'ให้แสงอบอุ่นในบ้าน' },
  rug:       { n: 'พรมทอ', model: 'rug_rectangle_stripes_A', h: 0.05, r: 1.2, terr: false, kind: 'deco', inside: true, flat: true, pts: 1, d: 'พรมลายทาง' },
  couch:     { n: 'โซฟา', model: 'couch_pillows', h: 1.0, r: 1.2, terr: false, kind: 'deco', inside: true, pts: 2, d: 'เฟอร์นิเจอร์' },
  cabinet:   { n: 'ตู้ไม้', model: 'cabinet_small_decorated', h: 1.1, r: 0.6, terr: false, kind: 'deco', inside: true, pts: 1, d: 'เฟอร์นิเจอร์' },
  plant:     { n: 'กระถางกระบองเพชร', model: 'cactus_medium_A', h: 1.0, r: 0.4, terr: false, kind: 'deco', inside: true, pts: 0.5, d: 'ต้นไม้ประดับ' },
};

// Recipes: out = item id or place:<id> or upgrade; st = required station
export const RECIPES = [
  { id: 'axe', cat: 'tool', out: 'axe', req: { stick: 3, pebble: 2, fiber: 2 }, d: 'ขวานชิ้นแรกที่ใช้ตัดต้นไม้' },
  { id: 'pick', cat: 'tool', out: 'pick', req: { stick: 3, pebble: 3, fiber: 2 }, d: 'ใช้ขุดหินและแร่' },
  { id: 'axe2', cat: 'tool', out: 'axe2', req: { plank: 2, copper: 4 }, st: 'workbench' },
  { id: 'pick2', cat: 'tool', out: 'pick2', req: { plank: 2, copper: 5 }, st: 'workbench' },
  { id: 'campfire', cat: 'build', out: 'place:campfire', req: { wood: 4, stone: 3 } },
  { id: 'workbench', cat: 'build', out: 'place:workbench', req: { wood: 8, stone: 4 } },
  { id: 'flag', cat: 'build', out: 'place:flag', req: { wood: 6, fiber: 6, stone: 2 } },
  { id: 'tent', cat: 'build', out: 'place:tent', req: { wood: 4, hide: 3, fiber: 6 } },
  { id: 'house', cat: 'build', out: 'place:house', req: { plank: 16, brick: 8, wood: 10 }, st: 'workbench' },
  { id: 'house2', cat: 'build', out: 'place:house2', req: { plank: 30, brick: 20, cloth: 6, fragment: 2 }, st: 'workbench' },
  { id: 'well', cat: 'build', out: 'place:well', req: { brick: 10, wood: 4 } },
  { id: 'lumbermill', cat: 'build', out: 'place:lumbermill', req: { plank: 12, brick: 6, copper: 4 }, st: 'workbench' },
  { id: 'mine', cat: 'build', out: 'place:mine', req: { plank: 10, brick: 10, copper: 6 }, st: 'workbench' },
  { id: 'grain', cat: 'build', out: 'place:grain', req: { wood: 8, fiber: 10, berry: 5 } },
  { id: 'windmill', cat: 'build', out: 'place:windmill', req: { plank: 20, brick: 12, cloth: 6 }, st: 'workbench' },
  { id: 'tower', cat: 'build', out: 'place:tower', req: { brick: 24, plank: 10, fragment: 3 }, st: 'workbench' },
  { id: 'fence', cat: 'build', out: 'place:fence', req: { wood: 2 } },
  { id: 'barrel', cat: 'build', out: 'place:barrel', req: { wood: 3 } },
  { id: 'crate', cat: 'build', out: 'place:crate', req: { wood: 3 } },
  { id: 'bed', cat: 'furn', out: 'place:bed', req: { plank: 6, cloth: 3 }, st: 'workbench' },
  { id: 'table', cat: 'furn', out: 'place:table', req: { plank: 4 }, st: 'workbench' },
  { id: 'chair', cat: 'furn', out: 'place:chair', req: { plank: 2 }, st: 'workbench' },
  { id: 'shelf', cat: 'furn', out: 'place:shelf', req: { plank: 6, fiber: 2 }, st: 'workbench' },
  { id: 'lamp', cat: 'furn', out: 'place:lamp', req: { plank: 2, gel: 2, copper: 1 }, st: 'workbench' },
  { id: 'rug', cat: 'furn', out: 'place:rug', req: { cloth: 3, hide: 1 }, st: 'workbench' },
  { id: 'couch', cat: 'furn', out: 'place:couch', req: { plank: 6, cloth: 4 }, st: 'workbench' },
  { id: 'cabinet', cat: 'furn', out: 'place:cabinet', req: { plank: 5 }, st: 'workbench' },
  { id: 'plant', cat: 'furn', out: 'place:plant', req: { stone: 2, fiber: 2 } },
  { id: 'plank', cat: 'mat', out: 'plank', n: 2, req: { wood: 2 }, st: 'workbench' },
  { id: 'brick', cat: 'mat', out: 'brick', n: 1, req: { stone: 3 }, st: 'workbench' },
  { id: 'cloth', cat: 'mat', out: 'cloth', n: 1, req: { fiber: 4 }, st: 'workbench' },
  { id: 'jam', cat: 'food', out: 'jam', req: { berry: 4 }, st: 'campfire' },
  { id: 'steak', cat: 'food', out: 'steak', req: { meat: 1 }, st: 'campfire' },
  { id: 'stew', cat: 'food', out: 'stew', req: { meat: 2, mushroom: 2, berry: 2 }, st: 'campfire' },
  { id: 'potion', cat: 'food', out: 'potion', req: { herb: 3, gel: 1 }, st: 'campfire' },
  { id: 'wep2', cat: 'wep', out: 'upgrade:2', req: { copper: 6, plank: 3, gel: 3 }, st: 'workbench', d: 'อาวุธทองแดง: พลังโจมตี +40%' },
  { id: 'wep3', cat: 'wep', out: 'upgrade:3', req: { crystal: 6, moonleaf: 4, fragment: 2 }, st: 'workbench', d: 'อาวุธผลึกจันทรา: พลังโจมตี +100% และเอฟเฟกต์น้ำแข็ง' },
  { id: 'wep4', cat: 'wep', out: 'upgrade:4', req: { fragment: 8, bone: 12, crystal: 6 }, st: 'workbench', d: 'อาวุธเศษโลกเก่า: พลังโจมตี +180% เอฟเฟกต์มิติ' },
];
export const RCAT = { tool: 'เครื่องมือ', build: 'สิ่งก่อสร้าง', furn: 'เฟอร์นิเจอร์', mat: 'วัสดุ', food: 'อาหาร/ยา', wep: 'อาวุธ' };
export const WEP_TIER = [null, { n: 'ธรรมดา', mul: 1, fx: null }, { n: 'ทองแดง', mul: 1.4, tint: 0xd9824a }, { n: 'ผลึกจันทรา', mul: 2.0, tint: 0x8fe3ff }, { n: 'เศษโลกเก่า', mul: 2.8, tint: 0xb78cff }];

export const RACES = {
  human: { n: 'มนุษย์', d: 'ปรับตัวเก่งทุกสถานการณ์', bonus: ['HP สูงสุด +15%', 'ค่าประสบการณ์ +10%'], hp: 1.15, exp: 1.1 },
  fox:   { n: 'ฟ็อกซ์คิน', d: 'เผ่าหูจิ้งจอกผู้ว่องไว รักการเก็บของ', bonus: ['ความเร็ว +12%', 'โอกาสเก็บของได้ 2 เท่า 25%'], spd: 1.12, dbl: 0.25 },
  elf:   { n: 'เอลฟ์', d: 'ผู้สืบทอดเวทมนตร์ของโลกเก่า', bonus: ['ดาเมจสกิล +18%', 'สตามินาฟื้นเร็ว +25%'], skill: 1.18, stareg: 1.25 },
  drake: { n: 'ดราโคเนียน', d: 'ลูกหลานมังกรผู้ทนทาน', bonus: ['พลังโจมตี +12%', 'ลดดาเมจที่ได้รับ 10%'], atk: 1.12, def: 0.9 },
};

export const CLASSES = {
  knight: { n: 'นักดาบ', model: 'Knight', show: ['1H_Sword', 'Round_Shield'], hats: ['Knight_Helmet'], range: 'melee', atk: 12, hp: 120, spd: 6.2, color: '#f2c94c',
    d: 'สมดุลทั้งรุกและรับ ฟันต่อเนื่องและมีโล่ป้องกัน',
    combo: ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab'], slash: 'sl_gold',
    skills: [
      { k: 'Q', n: 'ฟันพายุทอง', cd: 5, d: 'พุ่งไปข้างหน้าพร้อมฟันรุนแรง 260% ATK', id: 'dashslash' },
      { k: 'E', n: 'โล่ศักดิ์สิทธิ์', cd: 12, d: 'ลดดาเมจที่ได้รับ 70% เป็นเวลา 4 วินาที และสะท้อนดาเมจ', id: 'guard' },
      { k: 'R', n: 'วงแหวนพันดาบ', cd: 22, d: 'เรียกดาบหมุนรอบตัวโจมตีรัศมีกว้าง 500% ATK', id: 'swordring' }] },
  barbarian: { n: 'นักรบขวาน', model: 'Barbarian', show: ['2H_Axe'], hats: ['Barbarian_Hat'], range: 'melee', atk: 16, hp: 140, spd: 5.9, color: '#eb5757',
    d: 'พลังทำลายล้างสูง ฟันกว้าง ช้าแต่หนัก',
    combo: ['2H_Melee_Attack_Slice', '2H_Melee_Attack_Chop'], slash: 'sl_fire',
    skills: [
      { k: 'Q', n: 'พายุขวานหมุน', cd: 6, d: 'หมุนตัวฟันรอบทิศ 3 ครั้ง ครั้งละ 120% ATK', id: 'spin' },
      { k: 'E', n: 'กระแทกพสุธา', cd: 10, d: 'ทุบพื้นสร้างแรงสั่นสะเทือน 300% ATK และทำให้ศัตรูมึน', id: 'slam' },
      { k: 'R', n: 'โทสะเลือดมังกร', cd: 25, d: 'โจมตีและความเร็ว +50% เป็นเวลา 8 วินาที ฟื้น HP 20%', id: 'rage' }] },
  mage: { n: 'จอมเวท', model: 'Mage', show: ['2H_Staff'], hats: ['Mage_Hat'], range: 'ranged', atk: 11, hp: 95, spd: 6.0, color: '#9b51e0',
    d: 'โจมตีระยะไกล สกิลวงกว้างทำลายล้างสูง',
    combo: ['Spellcast_Shoot'], slash: 'orbs',
    skills: [
      { k: 'Q', n: 'ลูกไฟอัคคี', cd: 4, d: 'ยิงลูกไฟระเบิดเป็นวง 280% ATK', id: 'fireball' },
      { k: 'E', n: 'พัดสายฟ้า', cd: 9, d: 'ปล่อยสายฟ้ารูปพัดด้านหน้า 220% ATK', id: 'boltfan' },
      { k: 'R', n: 'ฝนดาวตก', cd: 24, d: 'เรียกอุกกาบาตถล่มพื้นที่ 6 ระลอก ระลอกละ 150% ATK', id: 'firerain' }] },
  rogue: { n: 'นักล่าเงา', model: 'Rogue', alt: 'Rogue_Hooded', show: ['1H_Crossbow', 'Knife_Offhand'], hats: [], range: 'ranged', atk: 9, hp: 100, spd: 6.8, color: '#27ae60',
    d: 'คล่องตัวที่สุด ยิงหน้าไม้เร็วและหลบหลีกเก่ง',
    combo: ['1H_Ranged_Shoot'], slash: 'sl_wind',
    skills: [
      { k: 'Q', n: 'ก้าวเงา', cd: 4, d: 'พุ่งทะลุศัตรู ฟันทุกตัวที่ผ่าน 200% ATK', id: 'shadowstep' },
      { k: 'E', n: 'พัดลูกดอก', cd: 7, d: 'ยิงลูกดอก 7 ดอกเป็นรูปพัด ดอกละ 90% ATK', id: 'fan' },
      { k: 'R', n: 'ฝนใบมีด', cd: 20, d: 'ใบมีดนับร้อยร่วงลงพื้นที่ 450% ATK', id: 'swordrain' }] },
};

// Regions of the fused continent
export const REGIONS = {
  meadow: { n: 'ทุ่งหญ้าเขียวขจี', sub: 'ผืนดินแรกที่หลอมรวมจากโลกเก่า', c: [0, 30], tier: 1, col: '#7cbf45' },
  moon:   { n: 'ป่าแสงจันทรา', sub: 'ป่าที่แสงจันทร์จากโลกอื่นไม่เคยลับฟ้า', c: [-135, -95], tier: 2, col: '#3e6f74' },
  mesa:   { n: 'หุบผาสีชาด', sub: 'ผาหินแดงที่เต็มไปด้วยสายแร่', c: [145, -10], tier: 3, col: '#d0703f' },
  frost:  { n: 'ที่ราบสูงน้ำแข็ง', sub: 'เศษเสี้ยวของโลกที่หยุดนิ่งไปตลอดกาล', c: [30, -160], tier: 4, col: '#dfeaf3' },
  swamp:  { n: 'บึงตะไคร่', sub: 'หนองน้ำที่เห็ดเรืองแสงนำทางผู้หลงทาง', c: [-145, 95], tier: 2, col: '#5d6e33' },
  coast:  { n: 'ชายฝั่งคลื่นคราม', sub: 'หาดทรายขาวริมทะเลไร้ขอบเขต', c: [40, 175], tier: 1, col: '#ead9a0' },
};

export const QUESTS = [
  { id: 'q1', n: 'มือเปล่าในโลกใหม่', d: 'เก็บกิ่งไม้ ก้อนหินเล็ก และเส้นใยจากพงหญ้า', goal: { have: { stick: 3, pebble: 3, fiber: 4 } }, rw: { exp: 30 } },
  { id: 'q2', n: 'เครื่องมือที่ใช่', d: 'คราฟต์ขวานหิน (กด C หรือปุ่มคราฟต์)', goal: { have: { axe: 1 } }, rw: { exp: 40, items: { pebble: 3, stick: 3 } } },
  { id: 'q3', n: 'เสียงขวานแรก', d: 'ตัดต้นไม้เก็บไม้ซุง 6 ท่อน และคราฟต์อีเต้อหิน', goal: { have: { wood: 6, pick: 1 } }, rw: { exp: 50 } },
  { id: 'q4', n: 'ไฟแห่งชีวิต', d: 'สร้างกองไฟ แล้วย่างอาหาร 1 จาน', goal: { built: { campfire: 1 }, cooked: 1 }, rw: { exp: 60, items: { berry: 4 } } },
  { id: 'q5', n: 'ดินแดนของฉัน', d: 'ปักธงอาณาเขตและสร้างโต๊ะช่าง', goal: { built: { flag: 1, workbench: 1 } }, rw: { exp: 80, items: { plank: 4 } } },
  { id: 'q6', n: 'บ้านหลังแรก', d: 'สร้างบ้านไม้หลังเล็กในอาณาเขต แล้ววางเตียงข้างใน', goal: { built: { house: 1, bed: 1 } }, rw: { exp: 150, items: { cloth: 3 } } },
  { id: 'q7', n: 'รอยแยกมิติ', d: 'เข้าสู่รอยแยกมิติ (จุดสีม่วงบนแผนที่) และพิชิตผู้พิทักษ์', goal: { rift: 1 }, rw: { exp: 250, items: { fragment: 2 } } },
  { id: 'q8', n: 'นักสำรวจทวีป', d: 'ค้นพบภูมิภาคทั้ง 6 แห่งของทวีป', goal: { regions: 6 }, rw: { exp: 300, items: { fragment: 3 } } },
  { id: 'q9', n: 'ตำนานผู้ตื่นจากซากโลก', d: 'ดินแดนระดับ 5 และอาวุธขั้นเศษโลกเก่า', goal: { terr: 5, wep: 4 }, rw: { exp: 1000 } },
];

export const SEASONS = ['ฤดูใบไม้ผลิ', 'ฤดูร้อน', 'ฤดูใบไม้ร่วง', 'ฤดูหนาว'];
export const DAY_LEN = 480; // seconds per in-game day
