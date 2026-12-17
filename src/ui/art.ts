import type { IconId } from '../contracts/visual'

export type ArtId = IconId | 'portrait' | 'crest' | 'coin' | 'skull'

// 所有图案共用 96 × 96 画板。技能满版，物件、头像和徽记留透明底。
const path = (fill: string, d: string, opacity = 1) =>
  `<path fill="${fill}" d="${d}" opacity="${opacity}"/>`
const paint = (name: string) => `url(#~${name})`
const stops = (colors: string[]) => colors.map((color, i) =>
  `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')
const metal = (id: string, ...colors: string[]) =>
  `<defs><linearGradient id="~${id}" x1="25%" y1="0%" x2="70%" y2="100%">${stops(colors)}</linearGradient></defs>`
const aura = (x: number, y: number, ...colors: string[]) =>
  `<defs><radialGradient id="~light" cx="${x}%" cy="${y}%" r="68%">${stops(colors)}</radialGradient></defs>
   <rect width="96" height="96" fill="${paint('light')}"/>`
const glints = (color: string, ...points: [number, number, number][]) =>
  points.map(([x,y,r]) => `<path transform="translate(${x} ${y}) scale(${r})" fill="${color}" d="M0-1Q.07-.08.76 0Q.07.08 0 1Q-.07.08-.76 0Q-.07-.08 0-1"/>`).join('')

const gold = metal('gold', '#fff5c5','#ffcf68','#d98c35','#ffe69b','#a45122')
const silver = metal('silver', '#f5ffff','#81a5c4','#4d6b8d','#d7f0ff','#6482a7')
const star = 'M48 26L52 45L62 49L52 53L48 73L44 53L34 49L44 45Z'

const slash = aura(57, 57, '#fff4ab','#ff982c','#a23b12','#4a1910','#140d15') +
  path('#ff871d','M-5 71L37 49L8 70L70 40L26 71L75 49L26 92L42 72L-5 98Z',.45) +
  path('#ff9337','M-2 38C32 1 114 -7 99 37L95 53Q96 9 32 24L49 17Q24 18-2 38') +
  path('#ffbe43','M1 87C54 65 93 17 25 31C80 5 88 24 87 37L94 22C98 55 62 80 21 92L48 74Z') +
  path('#fff295','M-4 91C64 65 100 13 37 28C75 12 88 25 80 44L90 31Q82 57 48 72L59 61Q42 78-4 91') +
  path('#fffdeb','M-6 91C56 68 102 16 46 25C94 12 94 50 34 78L42 71Z') +
  path('#ffdd7b','M2 47Q31 15 64 13Q25 20 2 47M17 66L30 48L27 57L53 40L43 52ZM63 84L96 54L86 68L92 65Z') +
  path('#fffbe5','M16 76L34 66L28 71ZM6 59L15 50L12 56ZM44 90L58 82L54 87ZM63 9L78 7L72 10Z') +
  glints('#ffffe8',[72,44,18],[29,30,7],[66,72,6],[20,62,4],[86,12,3])

const bolt = aura(52, 47, '#c8faff','#159cfd','#225095','#1c2653','#0c1126') +
  path('#3fbaff','M-2 81L30 55L2 67L37 46L11 40L39 38L29 12L48 37L93 0L70 33L98 20L75 47L100 55L67 53L75 80L54 59L41 89L44 61Z',.55) +
  path('#7efbff','M0 70L13 52L22 53L36 40L31 30L14 25L6 3L18 22L34 24L44 40L23 57L15 56ZM63 49L81 59L77 66L98 82L71 68L75 61L57 55ZM51 73L64 81L72 96L60 84L45 77ZM74 40L83 26L95 24L86 29L79 43Z') +
  path('#1570dd','M73 4L93 5L57 38L82 34L21 95L32 65L12 68L42 21Z') +
  path('#63eeff','M57 0H84L51 38L79 32L10 96L33 61L12 65Z') +
  path('#f4ffff','M66-1H81L43 42L72 37L16 93L42 55L17 61Z') +
  path('#fff','M0 64L19 54L23 55L41 37L24 57L19 56ZM61 51L80 60L76 66L93 77L74 67L78 61Z') +
  glints('#fff',[39,43,14],[77,33,9],[21,24,7],[62,74,5],[18,68,6])

const guard = aura(47, 42, '#d1f4ff','#5c99cc','#334866','#1d2639','#0f121c') + silver +
  path('#6ea7de','M2 24L17 64L6 57L28 83L21 81L43 96H53L79 77L68 83L90 54L80 61L93 23L54 64Z',.45) +
  path('#101b30','M48 5Q65 16 87 18Q88 74 48 92Q8 74 9 18Q31 16 48 5') +
  path(paint('silver'),'M48 5Q62 16 85 19Q85 71 48 89Q11 71 11 19Q34 16 48 5') +
  path('#e9fbff','M48 5Q63 16 85 19L75 25L48 15L21 25L11 19Q33 17 48 5') +
  path('#476381','M48 15V87Q76 72 79 24Z') +
  path('#11243e','M48 14Q61 22 77 25Q74 65 48 79Q22 65 19 25Q35 22 48 14') +
  path('#6495c2','M48 19L48 74Q26 61 24 29Q37 26 48 19') +
  path('#9cc2e1','M24 29Q37 26 48 19L48 33L29 51Z') +
  path('#32547c','M48 19V74Q70 61 72 29Q59 26 48 19') +
  path('#243858','M48 56L68 49Q63 65 48 74Z') +
  path('#bce9ff',star) + path('#fff','M48 26V49H34L44 45ZM48 49V73L52 53L62 49Z') +
  glints('#efffff',[18,19,13],[76,60,10],[87,33,5],[31,76,5])

const heal = aura(50, 54, '#fcffcf','#8bf796','#269d65','#115044','#08232b') +
  path('#88ffae','M6 60L34 66L20 24L42 48L48 0L55 42L82 5L67 53L96 34L71 69L86 63L61 95L57 73L29 96L37 83Z',.35) +
  path('#71f495','M9 69Q29 71 33 89L23 84Q15 83 9 69M64 93Q65 77 91 64Q82 87 64 93M4 18Q24 21 24 36Q9 35 4 18') +
  path('#dbffa6','M9 69L33 89L23 84Q15 83 9 69M64 93L91 64Q82 87 64 93M4 18L24 36Q9 35 4 18') +
  path('#329456','M34 14H62V33H82V61L75 68H62V82L56 87H34V63H14V35H34Z') +
  path('#fcffca','M35 12H61V33H82V58H61V79H35V58H14V33H35Z') +
  path('#b5fc8e','M35 79L41 73H55V53H76L82 58H61V79Z') +
  path('#90eba0','M61 12V33L55 39V18ZM14 58L20 52H41L35 58Z') +
  path('#fffef0','M41 18H55V39H76V52H55V73H41V52H20V39H41Z') +
  glints('#fcffda',[11,55,10],[74,20,12],[28,20,6],[62,75,9],[87,48,6],[47,88,5])

function coin(x: number, y: number) {
  return `<g transform="translate(${x} ${y})">
    <path fill="${paint('gold')}" stroke="#8a4724" stroke-width="1.6" d="M-25 0H25V10A25 11 0 0 1-25 10Z"/>
    <path fill="#ffe898" d="M-20 5L-12 9V20L-20 16ZM12 9L15 8V19L12 20Z"/>
    <ellipse rx="25" ry="11" fill="#ffda71" stroke="#fff4bd" stroke-width="2"/>
    <ellipse rx="19" ry="7" fill="#e99426"/>
    <path fill="#ffc949" d="M-18 2Q0-6 18 2Q0 12-18 2"/>
  </g>`
}

const artbook: Record<ArtId,string> = {
  slash, bolt, guard, heal,
  coin: gold + coin(64,46) + coin(64,31) + coin(64,16) + coin(32,69) + coin(32,54) +
    glints('#fff9d6',[46,9,11],[17,60,8]),
  crest: gold +
    path(paint('gold'),'M5 85V75L10 72V41L6 37V20H16V29H24V18H33V38L29 42V47L48 34L67 47V42L63 38V18H72V29H80V20H90V37L86 41V72L91 75V85H60V69Q60 58 48 52Q36 58 36 69V85Z') +
    path('#ffe5a6','M48 0Q50 17 61 19Q50 21 48 35Q46 21 35 19Q46 17 48 0'),
  skull: metal('bone','#fff6d9','#dfcbaa','#a58a76') +
    path(paint('bone'),'M17 52Q0 9 48 7Q96 9 79 52L84 65L70 70L66 85L30 85L26 70L12 65Z') +
    path('#473632','M20 39L42 46Q39 61 25 56Q18 53 20 39M76 39L54 46Q57 61 71 56Q78 53 76 39M48 56L55 68H41ZM39 86V74L43 86M57 86V74L53 86') +
    path('#fff6d9','M22 27Q28 12 48 12L40 19Z'),
  heart: metal('red','#ff9b82','#e94541','#952236') +
    path(paint('red'),'M48 88L10 48L7 28L22 12L39 14L48 25L58 14L74 12L89 28L86 48Z') +
    path('#ff6453','M48 78L18 46L26 26L48 34L69 26L77 46Z') +
    path('#ffbe9a','M10 36L22 12L39 14L48 25L33 21L23 27ZM48 25L58 14L74 12L60 19L48 34Z') +
    path('#ab1d32','M48 88L10 48L48 73L86 48Z'),
  sword: gold + silver +
    path('#26334a','M23 60L66 13L90 5L84 31L37 73Z') +
    path(paint('silver'),'M25 60L67 15L88 7L82 30L37 71Z') +
    path('#f2ffff','M25 60L67 15L88 7L33 66Z') +
    path('#597896','M33 66L88 7L76 27L37 68Z') +
    path('#812933','M7 81L29 58L38 68L15 90Z') +
    path(paint('gold'),'M9 47L16 41L55 80L48 87L33 70L26 71L25 63ZM4 82L14 78L19 83L15 92L6 91Z') +
    path('#ffecab','M9 47L16 41L30 58L16 49ZM17 72L25 78L15 76ZM22 67L30 73L20 71Z') +
    glints('#fff',[67,19,15],[24,54,7]),
  shield: gold +
    path(paint('gold'),'M48 5Q62 16 85 19Q85 71 48 89Q11 71 11 19Q34 16 48 5') +
    path('#712f30','M48 14Q61 22 77 25Q74 65 48 79Q22 65 19 25Q35 22 48 14') +
    path('#b04f3e','M48 14V79Q22 65 19 25Q35 22 48 14') +
    path('#f8d289',star) + path('#fff','M48 26V49H34L44 45Z') +
    glints('#fffad7',[20,19,11],[78,48,7]),
  ring: gold +
    `<g transform="rotate(38 48 48)"><ellipse cx="48" cy="56" rx="28" ry="35" stroke="#965020" fill="none" stroke-width="14"/>
     <ellipse cx="48" cy="54" rx="28" ry="35" stroke="${paint('gold')}" fill="none" stroke-width="12"/>` +
    path('#fff2bb','M17 54Q22 79 38 83Q21 67 22 38ZM73 51L80 40L78 56Z') +
    path(paint('gold'),'M21 20L34 4H62L75 20L65 39H31Z') +
    path('#982032','M28 20L38 9H58L68 20L62 34H34Z') +
    path('#ff4e45','M28 20L38 9H58L68 20L57 27H39Z') +
    path('#ffae91','M28 20L38 9H58L40 15L39 27Z') +
    '</g>' + glints('#fffadd',[55,12,14],[16,56,7]),
  amulet: gold +
    `<path d="M11 8Q17 39 48 45Q79 39 85 8" stroke="${paint('gold')}" stroke-width="8" stroke-dasharray="7 2" fill="none"/>` +
    path(paint('gold'),'M40 44L36 35L48 28L60 35L56 44L78 60L48 93L18 60Z') +
    path('#134675','M48 43L69 60L48 84L27 60Z') +
    path('#15b8ce','M48 43L69 60L48 69L27 60Z') +
    path('#97faff','M48 43V69L27 60Z') +
    path('#f6ffff','M48 43L39 57L27 60Z') +
    glints('#fffadd',[37,54,12],[76,27,7]),
  flame: metal('fire','#ffdb79','#ff762d','#ce3025','#8e2431') +
    path(paint('fire'),'M48 92C22 93 2 68 20 34Q22 48 32 49Q28 34 44 22Q52 13 47 3Q72 17 63 43Q74 37 76 27Q102 84 48 92') +
    path('#ffb532','M49 88Q18 83 25 54L35 65Q46 56 45 43Q56 49 56 58Q69 54 73 44Q80 86 49 88') +
    path('#fff5a3','M48 87Q32 82 43 63L46 71Q54 66 58 60Q66 80 48 87'),
  frost: path('#3977be','M47 92L15 78L4 35L30 48L23 29L49 3L65 32L61 52L89 29L82 73Z') +
    path('#79e4ff','M47 92L15 78L4 35L25 56ZM25 32L49 3L47 83ZM54 84L67 47L89 29L77 61Z') +
    path('#ecffff','M25 32L49 3L65 32L47 22ZM4 35L19 53L22 75ZM89 29L72 58L60 78Z') +
    path('#4c9bfc','M47 83V22L65 32ZM52 90L77 62L82 73Z') +
    glints('#efffff',[29,33,13],[67,64,9]),
  gem: path('#194580','M5 43L26 15H70L91 43L48 87Z') +
    path('#368cd7','M5 43L26 15H70L91 43L48 69ZM48 87L29 43H67Z') +
    path('#85f4ff','M5 43L26 15H70L91 43L65 34L48 43L28 34Z') +
    path('#54bcf7','M28 34L48 43V77ZM65 34L91 43L48 87Z') +
    path('#eaffff','M5 43L26 15L31 26ZM26 15H70L48 28Z') +
    glints('#fff',[30,24,16],[76,48,7]),
  portrait: silver +
    path('#273043','M4 96Q10 74 32 70H67Q85 75 91 96Z') +
    path(paint('silver'),'M7 96L10 82L23 76L39 85L31 96ZM71 81L79 78L91 91V96H77Z') +
    path('#72242c','M16 73L29 63L73 65L73 79L53 91L26 85Z') +
    path('#44272a','M13 57L9 34L20 14L53 7L80 25L84 48L78 69L47 76L25 69Z') +
    path('#d18c5b','M31 43L65 22L80 37L76 66L61 76L37 71L31 65L20 62L19 51Z') +
    path('#ffcd92','M37 39L65 22L80 37L76 64L66 71L45 69L37 64Z') +
    path('#ebaa70','M37 62L46 68L66 71L76 64L61 76L37 71Z') +
    path('#301e23','M45 47L51 48L51 59L45 58ZM68 46L73 44L73 56L68 57Z') +
    path('#77402b','M8 62L11 46L1 44L17 31L3 28L27 18L18 7L40 12L53 2L69 14L70 4L87 24L93 41L78 35L68 27L65 40L58 34L34 50L30 60L24 46Z') +
    path('#a25930','M8 62L21 35L3 28L27 18L18 7L40 12L53 2L69 14L70 4L87 24L93 41L78 26L61 22L46 32L58 34L34 43L24 41Z') +
    path('#cd7d3f','M3 28L27 18L47 22L22 23ZM18 7L40 12L53 2L69 14L47 22ZM70 4L87 24L75 18ZM46 32L61 22L58 34L34 43Z') +
    path('#f2b35b','M18 7L40 12L47 22L38 16ZM53 2L69 14L61 13ZM70 4L87 24L80 19ZM61 22L58 34L55 30Z') +
    path('#c33831','M22 66L51 74L67 73L74 68L73 79L54 88L22 79Z') +
    path('#f05d40','M22 66L51 74L67 73L51 78L28 72ZM38 78L57 82L73 76L56 86Z') +
    path('#efae43','M65 76L69 79L73 79L73 83L76 86L71 88L70 92L66 90L62 92L61 88L57 86L60 82L60 79L64 79Z') +
    glints('#fff0a5',[66,84,6])
}

// 同一技能可以在技能栏与弹窗中同时显示，每份 SVG 的渐变引用独立。
let serial = 0
export function art(id: ArtId): string {
  const body = artbook[id].replaceAll('~', `ta${++serial}-`)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 96 96" aria-hidden="true">${body}</svg>`
}
