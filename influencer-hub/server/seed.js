// Made-up creators for `npm run demo`. Never runs against the real database.
import { cityById, searchCities } from './cities.js';
import { hashPassword } from './security.js';

const PEOPLE = `demo|Demo Creator|Jaipur|Lifestyle|48200|9100|12400|2100|8300|1900
aarohi_eats|Aarohi Mehta|Jaipur|Food|182000|41200|22100|5200|64000|12800
pinkcityfits|Kabir Rathore|Jaipur|Fashion|96400|28700|0|0|0|0
desertframes|Naina Shekhawat|Jaipur|Photography|51900|15300|8700|900|0|0
gulabi_gully|Ravi Saini|Jaipur|Travel|33700|12100|41000|7700|19800|3300
ajmer_adda|Farhan Ali|Ajmer|Comedy|74100|39800|15600|4100|120000|30200
lens_of_alwar|Pooja Yadav|Alwar|Photography|27800|6400|0|0|0|0
bluecityvlogs|Dev Solanki|Jodhpur|Travel|141000|22300|38000|5000|210000|44100
lakeside_ira|Ira Paliwal|Udaipur|Travel|208000|51700|12000|2600|0|0
dilli_drip|Sana Kapoor|Delhi|Fashion|612000|94000|44000|8000|88000|16500
gurgaongains|Arjun Malik|Gurgaon|Fitness|325000|38100|0|0|430000|60200
agra_aftermath|Mohit Jain|Agra|History|58800|17900|21900|6100|92000|15000
reelwali_ritu|Ritu Sharma|Mumbai|Dance|1240000|318000|210000|42000|340000|71000
bengalurubytes|Karthik Rao|Bengaluru|Tech|287000|33000|0|0|910000|143000
kolkata_canvas|Mitali Sen|Kolkata|Art|119000|42600|31000|6900|0|0
lagoslaughs|Tunde Bakare|Lagos|Comedy|870000|264000|520000|98000|610000|120000
paulistana.eats|Bia Rocha|São Paulo|Food|534000|87000|76000|9000|145000|24000
brickandbloom|Ellie Marsh|London|Home|402000|46000|33000|3800|71000|9900
seoulscoop|Min-ji Han|Seoul|Beauty|1580000|297000|0|0|1200000|205000
bk_beatlab|Marcus Lee|New York City|Music|690000|101000|58000|7100|1450000|233000
cairocooks|Laila Nasser|Cairo|Food|455000|72000|690000|133000|98000|17000
javaandjourneys|Bayu Pratama|Jakarta|Travel|318000|66000|140000|22000|260000|41000`;

const POSTS = [
  ['reelwali_ritu', 'trends', 'The slow-zoom transition is already dying, what replaces it?', 'My last three #reels with the slow zoom did half the usual reach. Straight cuts on the beat are back up. Anyone else seeing it? #transitions', 3, 41],
  ['pinkcityfits', 'collabs', 'Anyone in Jaipur free for a rooftop shoot on Sunday?', 'I have the location near Hawa Mahal and one ring light. Looking for a photographer and one more fashion creator. We tag each other. #jaipur #collab', 5, 18],
  ['gurgaongains', 'brands', 'What do you charge for one reel at around 300k followers?', 'A protein brand offered me product plus a small fee and wants usage rights for a year. That feels low. How do you price usage? #brandDeals', 9, 63],
  ['bengalurubytes', 'gear', 'You do not need the new phone. Fix your audio first.', 'I tested a wired lav mic against my phone mic on the same script. Watch time went up on every video with the lav. #audio #reels', 14, 57],
  ['ajmer_adda', 'growth', 'Posting daily burnt me out. Three a week grew faster.', 'Two months of daily posting, then two months of three a week. The second stretch won on follows and comments. Sharing in case someone needs permission to slow down. #growth', 22, 88],
  ['lagoslaughs', 'trends', 'Skits under 20 seconds are getting shared more than long ones', 'The punchline has to land before the thumb moves. #skits #reels', 28, 34],
  ['lakeside_ira', 'offtopic', 'Best creator meetup you have been to?', 'Thinking of hosting one by the lake in Udaipur this spring. Tell me what made a good one good. #collab', 40, 22],
];
const COMMENTS = [
  [1, 'bk_beatlab', 'Straight cuts, yes. And let the song breathe for a second before the first one.', null],
  [1, 'demo', 'Same here. My #jaipur street clips do better with no transition at all.', 1],
  [1, 'seoulscoop', 'It still works for beauty before and afters. Everything else, no.', null],
  [2, 'desertframes', 'I can shoot! Sunday after 4 when the light softens?', null],
  [2, 'pinkcityfits', 'Perfect. Sending you the pin.', 4],
  [3, 'dilli_drip', 'Usage for a year should cost as much as the reel again. Ask for 3 months instead.', null],
  [5, 'aarohi_eats', 'Needed this today.', null],
];
const CHAT = [
  ['aarohi_eats', 'Morning Jaipur! Anyone filming at the food festival today?'],
  ['gulabi_gully', 'Heading there by 5. Parking on the east side is easier.'],
  ['desertframes', 'Golden hour from the fort wall is unreal right now'],
];

export async function seed(db) {
  if (db.get('SELECT 1 FROM users LIMIT 1')) return;
  const now = Date.now(), H = 36e5;
  // Only @demo can log in; an empty stored password never matches.
  const demoPassword = await hashPassword('demo1234');
  db.tx(() => {
    const id = {};
    for (const line of PEOPLE.split('\n')) {
      const [h, name, cityName, niche, ...n] = line.split('|');
      const handle = h.replace('.', '_');
      const c = cityById(searchCities(cityName)[0].id);
      id[handle] = db.run('INSERT INTO users (email,password,handle,name,niche,bio,city_id,city,country,lat,lon,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        `${handle}@demo.example`, handle === 'demo' ? demoPassword : '', handle, name, niche, `${niche} from ${c.name}.`, c.id, c.name, c.country, c.lat, c.lon, now - 60 * 24 * H).lastInsertRowid;
      ['instagram', 'facebook', 'youtube'].forEach((p, i) => {
        if (+n[i * 2]) db.run('INSERT INTO accounts (user_id,platform,external_id,username,followers,reactions,fetched_at) VALUES (?,?,?,?,?,?,?)',
          id[handle], p, `demo-${id[handle]}`, handle, +n[i * 2], +n[i * 2 + 1], now);
      });
    }
    const people = Object.values(id);
    POSTS.forEach(([h, topic, title, body, hours, votes], i) => {
      const pid = db.run('INSERT INTO posts (user_id,topic,title,body,created_at) VALUES (?,?,?,?,?)', id[h], topic, title, body, now - hours * H).lastInsertRowid;
      for (const m of `${title} ${body}`.matchAll(/#(\w+)/g)) db.run('INSERT OR IGNORE INTO post_tags VALUES (?,?)', pid, m[1].toLowerCase());
      people.filter((_, k) => (k * 7 + i * 5) % 90 < votes).forEach((u) => db.run('INSERT INTO post_votes VALUES (?,?,1)', pid, u));
    });
    COMMENTS.forEach(([p, h, body, parent], i) => db.run('INSERT INTO comments (post_id,user_id,body,parent_id,created_at) VALUES (?,?,?,?,?)', p, id[h], body, parent, now - (2 - i * 0.2) * H));
    const jaipur = searchCities('Jaipur')[0].id;
    CHAT.forEach(([h, body], i) => db.run('INSERT INTO messages (room,user_id,body,created_at) VALUES (?,?,?,?)', `city:${jaipur}`, id[h], body, now - (30 - i * 9) * 6e4));
  });
}
