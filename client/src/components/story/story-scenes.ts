// The ARTINU loading story: five hand-painted scenes, drawn as SVG (viewBox 800 x 500).
// A girl gets her first camera, photographs a deer in a forest, walks a city street,
// the photograph is framed, and it hangs on a cafe wall.

const SKIN = '#c38b62', SKIN_D = '#a9714c', HAIR = '#2b1f19', KURTA = '#e3a83f', KURTA_D = '#c4862b', SCARF = '#3f8d88', LEG = '#7b6283', SANDAL = '#7a4b33';

/** The girl, seen from the front, holding the camera at her chest (scene 1) or with it hanging from its strap (scene 5). */
function girlFront(x: number, y: number, s: number, pose: 'hold' | 'smile'): string {
  const hands = pose === 'hold'
    ? `<path d="M-23,-114 C-34,-104 -30,-92 -18,-96" fill="none" stroke="${KURTA}" stroke-width="9" stroke-linecap="round"/>
       <path d="M23,-114 C34,-104 30,-92 18,-96" fill="none" stroke="${KURTA}" stroke-width="9" stroke-linecap="round"/>
       <path d="M-12,-124 Q0,-112 12,-124" fill="none" stroke="#9c3d33" stroke-width="2"/>
       <rect x="-17" y="-110" width="34" height="22" rx="5" fill="#3b3430"/><rect x="-11" y="-114" width="10" height="5" rx="1.5" fill="#3b3430"/>
       <circle cx="2" cy="-99" r="8.5" fill="#252120"/><circle cx="2" cy="-99" r="5" fill="#6f8b95"/><circle cx="0" cy="-101" r="1.8" fill="#e8f1f2" opacity=".9"/>
       <circle cx="11" cy="-106" r="1.6" fill="#e9c46a"/>
       <circle cx="-19" cy="-97" r="4.6" fill="${SKIN}"/><circle cx="19" cy="-97" r="4.6" fill="${SKIN}"/>`
    : `<path d="M-23,-114 C-30,-96 -22,-74 -8,-70" fill="none" stroke="${KURTA}" stroke-width="9" stroke-linecap="round"/>
       <path d="M23,-114 C30,-96 22,-74 8,-70" fill="none" stroke="${KURTA}" stroke-width="9" stroke-linecap="round"/>
       <circle cx="-5" cy="-69" r="4.4" fill="${SKIN}"/><circle cx="5" cy="-69" r="4.4" fill="${SKIN}"/>
       <path d="M-12,-124 Q-6,-100 0,-98 Q6,-100 12,-124" fill="none" stroke="#9c3d33" stroke-width="2"/>
       <rect x="-11" y="-100" width="22" height="15" rx="4" fill="#3b3430"/><circle cx="0" cy="-92" r="5" fill="#252120"/><circle cx="0" cy="-92" r="2.8" fill="#6f8b95"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="0" rx="34" ry="6" fill="#5a3d2c" opacity=".16"/>
    <rect x="-13" y="-50" width="9" height="46" rx="4" fill="${LEG}"/><rect x="4" y="-50" width="9" height="46" rx="4" fill="${LEG}"/>
    <ellipse cx="-9" cy="-3" rx="8" ry="3.6" fill="${SANDAL}"/><ellipse cx="9" cy="-3" rx="8" ry="3.6" fill="${SANDAL}"/>
    <path d="M-31,-46 L-21,-118 Q0,-127 21,-118 L31,-46 Q0,-39 -31,-46Z" fill="${KURTA}"/>
    <path d="M-31,-46 L-29.5,-55 Q0,-48 29.5,-55 L31,-46 Q0,-39 -31,-46Z" fill="${KURTA_D}"/>
    <g fill="${KURTA_D}" opacity=".55"><circle cx="-12" cy="-80" r="1.6"/><circle cx="0" cy="-70" r="1.6"/><circle cx="12" cy="-82" r="1.6"/><circle cx="-6" cy="-60" r="1.6"/><circle cx="8" cy="-62" r="1.6"/></g>
    <path d="M-19,-119 Q4,-98 26,-62 L31,-68 Q10,-103 -10,-123Z" fill="${SCARF}" opacity=".92"/>
    <rect x="-5" y="-128" width="10" height="10" fill="${SKIN_D}"/>
    <path d="M-23,-150 Q-30,-120 -20,-108 L-14,-130Z" fill="${HAIR}"/>
    <circle cx="0" cy="-144" r="21" fill="${SKIN}"/>
    <path d="M-22,-146 Q-24,-170 0,-170 Q24,-170 22,-146 Q17,-160 4,-158 Q-6,-152 -22,-146Z" fill="${HAIR}"/>
    <path d="M18,-152 Q30,-140 24,-118 Q22,-104 26,-94" fill="none" stroke="${HAIR}" stroke-width="8" stroke-linecap="round"/>
    <circle cx="26" cy="-92" r="3.6" fill="#c0463a"/>
    <circle cx="-17" cy="-160" r="3.4" fill="#c0463a"/>
    <ellipse cx="-7.5" cy="-143" rx="2.1" ry="2.7" fill="${HAIR}"/><ellipse cx="7.5" cy="-143" rx="2.1" ry="2.7" fill="${HAIR}"/>
    <circle cx="-12" cy="-135" r="4.2" fill="#e5857a" opacity=".42"/><circle cx="12" cy="-135" r="4.2" fill="#e5857a" opacity=".42"/>
    <path d="M-5,-133 Q0,-128.5 5,-133" fill="none" stroke="#7d3a2d" stroke-width="1.8" stroke-linecap="round"/>
    ${hands}
  </g>`;
}

/** The girl seen from behind, camera raised to her eye (scenes 2 and 3). */
function girlBack(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="0" rx="34" ry="6" fill="#2f2a20" opacity=".18"/>
    <rect x="-13" y="-50" width="9" height="46" rx="4" fill="${LEG}"/><rect x="4" y="-50" width="9" height="46" rx="4" fill="${LEG}"/>
    <ellipse cx="-9" cy="-3" rx="7" ry="3.4" fill="${SANDAL}"/><ellipse cx="9" cy="-3" rx="7" ry="3.4" fill="${SANDAL}"/>
    <path d="M-31,-46 L-21,-118 Q0,-127 21,-118 L31,-46 Q0,-39 -31,-46Z" fill="${KURTA}"/>
    <path d="M-31,-46 L-29.5,-55 Q0,-48 29.5,-55 L31,-46 Q0,-39 -31,-46Z" fill="${KURTA_D}"/>
    <path d="M-21,-118 Q-6,-112 -2,-70 L-12,-64 Q-14,-100 -24,-110Z" fill="${SCARF}" opacity=".9"/>
    <path d="M-21,-116 C-36,-122 -38,-138 -20,-150" fill="none" stroke="${KURTA}" stroke-width="9" stroke-linecap="round"/>
    <path d="M21,-116 C36,-122 38,-138 20,-150" fill="none" stroke="${KURTA}" stroke-width="9" stroke-linecap="round"/>
    <circle cx="-19" cy="-151" r="4.4" fill="${SKIN}"/><circle cx="19" cy="-151" r="4.4" fill="${SKIN}"/>
    <rect x="-23" y="-160" width="8" height="9" rx="2" fill="#3b3430"/><rect x="15" y="-160" width="8" height="9" rx="2" fill="#3b3430"/>
    <circle cx="0" cy="-145" r="21" fill="${HAIR}"/>
    <path d="M-8,-160 Q0,-166 8,-160" fill="none" stroke="#4a3a30" stroke-width="1.5" opacity=".6"/>
    <path d="M0,-128 Q4,-112 -2,-98 Q-6,-86 0,-76" fill="none" stroke="${HAIR}" stroke-width="8" stroke-linecap="round"/>
    <g fill="${HAIR}"><ellipse cx="1" cy="-116" rx="5" ry="4"/><ellipse cx="-1" cy="-104" rx="5" ry="4"/><ellipse cx="-3" cy="-92" rx="4.6" ry="3.8"/></g>
    <circle cx="0" cy="-74" r="3.6" fill="#c0463a"/>
    <path d="M-18,-124 Q0,-118 18,-124" fill="none" stroke="#9c3d33" stroke-width="2"/>
  </g>`;
}

/** The deer photograph, as printed: used small in the forest scene's viewfinder, the frame, and the cafe wall. */
export const PRINT = (w: string, h: string): string => `<svg viewBox="0 0 160 200" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"><g filter="url(#ss-paint)">
  <rect width="160" height="200" fill="#d9e4c9"/>
  <path d="M0,0 H160 V120 Q80,104 0,124Z" fill="#c6d8b0"/>
  <path d="M60,0 L110,0 L150,200 L40,200Z" fill="#f6e3a1" opacity=".45"/>
  <g fill="#53795b"><rect x="12" y="0" width="12" height="200"/><rect x="128" y="0" width="16" height="200"/></g>
  <g fill="#6f9a6c"><ellipse cx="18" cy="30" rx="38" ry="34"/><ellipse cx="138" cy="24" rx="40" ry="36"/></g>
  <path d="M0,150 Q80,138 160,152 V200 H0Z" fill="#8fae73"/>
  <g transform="translate(78 150)" fill="#a4683f">
    <ellipse cx="0" cy="-22" rx="20" ry="11"/><rect x="-16" y="-16" width="4" height="22" rx="2"/><rect x="-7" y="-15" width="4" height="22" rx="2"/><rect x="8" y="-16" width="4" height="22" rx="2"/><rect x="14" y="-15" width="4" height="21" rx="2"/>
    <path d="M14,-28 L22,-46 L30,-44 L26,-30Z"/><ellipse cx="27" cy="-46" rx="6" ry="5"/>
    <path d="M24,-50 L20,-62 M24,-50 L28,-63 M28,-51 L34,-60" stroke="#7b4a2c" stroke-width="1.6" fill="none"/>
    <circle cx="29" cy="-47" r="1" fill="#2b1f19"/><g fill="#f4e7cf" opacity=".85"><circle cx="-8" cy="-25" r="1.6"/><circle cx="-1" cy="-27" r="1.6"/><circle cx="6" cy="-24" r="1.6"/></g>
  </g>
</g></svg>`;

const DEFS = `<defs>
  <radialGradient id="s1Sun" cx="22%" cy="20%" r="70%"><stop offset="0" stop-color="#fff4d6"/><stop offset="1" stop-color="#f3e6cf"/></radialGradient>
  <linearGradient id="s1Beam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2c2" stop-opacity=".9"/><stop offset="1" stop-color="#fff2c2" stop-opacity="0"/></linearGradient>
  <linearGradient id="s2Sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef1dc"/><stop offset="1" stop-color="#cfe0bd"/></linearGradient>
  <linearGradient id="s2Ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3bf" stop-opacity=".85"/><stop offset="1" stop-color="#fff3bf" stop-opacity="0"/></linearGradient>
  <linearGradient id="s3Sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7dcc0"/><stop offset=".6" stop-color="#f3e7d4"/><stop offset="1" stop-color="#efe4d2"/></linearGradient>
  <linearGradient id="s5Wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1e3c9"/><stop offset="1" stop-color="#e9d6b6"/></linearGradient>
  <radialGradient id="s5Glow" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="#ffe3a3" stop-opacity=".95"/><stop offset="1" stop-color="#ffe3a3" stop-opacity="0"/></radialGradient>
</defs>`;

/* ---------------- 1. A first camera ---------------- */
const scene1: Omit<StoryScene, 'id' | 'caption' | 'wash'> = {
  back: `<rect width="800" height="500" fill="url(#s1Sun)"/>
    <rect x="70" y="60" width="250" height="230" rx="6" fill="#d7c4a5"/>
    <rect x="84" y="74" width="222" height="202" fill="#cfe2d3"/>
    <g fill="#9fc29b"><ellipse cx="120" cy="230" rx="70" ry="60"/><ellipse cx="250" cy="220" rx="80" ry="70"/><ellipse cx="190" cy="150" rx="70" ry="54" fill="#b6d3ab"/></g>
    <rect x="193" y="74" width="6" height="202" fill="#d7c4a5"/><rect x="84" y="172" width="222" height="6" fill="#d7c4a5"/>
    <path d="M56,52 C70,120 62,220 76,300 L104,300 C92,230 100,130 92,52Z" fill="#e9b8a2"/><path d="M70,60 C78,140 74,220 86,296" stroke="#d99e88" stroke-width="3" fill="none"/>
    <path d="M334,52 C320,120 328,220 314,300 L286,300 C298,230 290,130 298,52Z" fill="#e9b8a2"/><path d="M320,60 C312,140 316,220 304,296" stroke="#d99e88" stroke-width="3" fill="none"/>
    <rect x="50" y="46" width="290" height="10" rx="5" fill="#b8875f"/>
    <g transform="translate(560 40)"><path d="M0,0 V40" stroke="#8a6a50" stroke-width="2"/><path d="M-22,40 H22 L16,64 H-16Z" fill="#c97552"/><ellipse cx="0" cy="40" rx="30" ry="12" fill="#7fa874"/><path d="M-20,46 Q-34,80 -24,104 M14,48 Q30,84 18,110 M0,50 Q2,84 -4,96" stroke="#6f9a66" stroke-width="5" fill="none" stroke-linecap="round"/></g>
    <path d="M84,74 L306,74 L700,500 L330,500Z" fill="url(#s1Beam)" opacity=".65"/>
    <rect x="0" y="380" width="800" height="120" fill="#e2cfb1"/>
    <path d="M0,380 H800" stroke="#cdb593" stroke-width="3"/>
    <ellipse cx="400" cy="462" rx="250" ry="32" fill="#d98f6c" opacity=".55"/><ellipse cx="400" cy="462" rx="210" ry="24" fill="none" stroke="#f1d2a6" stroke-width="4" opacity=".7"/>
    <g fill="#fff6d8" opacity=".9"><circle cx="210" cy="200" r="2"/><circle cx="260" cy="260" r="1.6"/><circle cx="340" cy="230" r="2.2"/><circle cx="300" cy="320" r="1.5"/><circle cx="420" cy="300" r="1.8"/></g>`,
  mid: `<rect x="430" y="300" width="330" height="22" rx="4" fill="#a7744f"/>
    <rect x="446" y="322" width="12" height="120" fill="#8d5f40"/><rect x="732" y="322" width="12" height="120" fill="#8d5f40"/>
    <g transform="translate(620 300)">
      <path d="M-62,0 L-56,-56 L56,-56 L62,0Z" fill="#f0e7da"/><path d="M-56,-56 L-74,-70 L-10,-74 L-2,-56Z" fill="#e7dccb"/><path d="M56,-56 L74,-66 L14,-76 L2,-56Z" fill="#ece1d1"/>
      <path d="M-8,-56 L-8,0 M8,-56 L8,0" stroke="#d4574a" stroke-width="7"/>
      <path d="M0,-58 C-24,-86 -40,-62 -6,-58 C-34,-46 -22,-36 0,-56 C22,-36 34,-46 6,-58 C40,-62 24,-86 0,-58Z" fill="#d4574a"/>
      <path d="M-40,-30 Q-30,-20 -40,-10 M30,-34 Q38,-22 30,-12" stroke="#e8c79d" stroke-width="2" fill="none"/>
    </g>
    <g fill="#f6d27a"><path d="M330,150 l4,10 10,4 -10,4 -4,10 -4,-10 -10,-4 10,-4Z"/><path d="M450,120 l3,7 7,3 -7,3 -3,7 -3,-7 -7,-3 7,-3Z" opacity=".8"/><path d="M290,214 l3,6 6,3 -6,3 -3,6 -3,-6 -6,-3 6,-3Z" opacity=".7"/></g>`,
  front: girlFront(390, 452, 1.85, 'hold') + `<g fill="#6d9b67" opacity=".9"><ellipse cx="60" cy="460" rx="70" ry="40"/><ellipse cx="20" cy="420" rx="34" ry="54"/></g><rect x="30" y="440" width="60" height="60" fill="#b56a48"/>`,
};

/* ---------------- 2. Into the forest ---------------- */
const trees = (xs: [number, number][], fill: string, top: number, bottom: number): string => xs.map(([x, w]) => `<path d="M${x - w / 2},${bottom} L${x - w * 0.36},${top} L${x + w * 0.36},${top} L${x + w / 2},${bottom}Z" fill="${fill}"/>`).join('');
const scene2: Omit<StoryScene, 'id' | 'caption' | 'wash'> = {
  back: `<rect width="800" height="500" fill="url(#s2Sky)"/>
    ${trees([[40, 26], [150, 20], [260, 30], [520, 22], [610, 28], [720, 24]], '#a9c49b', -10, 380)}
    <g fill="#bcd3a8"><ellipse cx="80" cy="40" rx="140" ry="90"/><ellipse cx="330" cy="10" rx="170" ry="80"/><ellipse cx="640" cy="30" rx="190" ry="100"/></g>
    <g fill="url(#s2Ray)"><path d="M300,0 L360,0 L520,500 L380,500Z"/><path d="M420,0 L450,0 L600,500 L540,500Z" opacity=".7"/><path d="M200,0 L230,0 L300,500 L240,500Z" opacity=".55"/></g>
    <path d="M0,360 Q200,330 400,350 T800,345 V500 H0Z" fill="#a9c58f"/>`,
  mid: `${trees([[110, 46], [690, 56]], '#6f5541', -10, 420)}
    <g fill="#7ea777"><ellipse cx="110" cy="40" rx="130" ry="96"/><ellipse cx="700" cy="30" rx="150" ry="110"/></g>
    <g fill="#5f8b62" opacity=".8"><ellipse cx="60" cy="90" rx="80" ry="50"/><ellipse cx="760" cy="100" rx="90" ry="56"/></g>
    <ellipse cx="400" cy="352" rx="420" ry="26" fill="#f4f6e6" opacity=".55"/>
    <path d="M290,500 C340,452 430,440 404,404 C392,388 424,376 446,372 L458,374 C442,384 436,396 452,412 C478,440 520,470 590,500Z" fill="#e3d6a8" opacity=".9"/>
    <g transform="translate(250 330)" fill="#5f8b62"><rect x="-6" y="-120" width="12" height="130" fill="#7a5d47"/><ellipse cx="0" cy="-130" rx="46" ry="40"/><ellipse cx="-18" cy="-150" rx="28" ry="22" fill="#76a171"/></g>
    <g transform="translate(560 336)" fill="#5f8b62"><rect x="-5" y="-110" width="10" height="118" fill="#7a5d47"/><ellipse cx="0" cy="-120" rx="40" ry="36"/><ellipse cx="14" cy="-138" rx="24" ry="20" fill="#76a171"/></g>
    <path d="M520,96 q10,-8 18,0 q8,-8 18,0" stroke="#4d5b4a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <g transform="translate(468 352) scale(.9)">${PRINT_DEER()}</g>`,
  front: girlBack(330, 470, 1.55) + `<g fill="#4e7a55"><path d="M0,500 Q30,410 70,380 Q60,440 100,420 Q90,470 140,500Z"/><path d="M800,500 Q770,420 720,400 Q740,450 690,440 Q710,480 660,500Z"/></g>
    <g fill="#6f9d68" opacity=".9"><path d="M120,500 Q140,450 180,440 Q160,480 200,500Z"/><path d="M600,500 Q620,456 660,452 Q640,486 680,500Z"/></g>
    <g transform="translate(212 478)"><rect x="-2" y="-12" width="4" height="12" fill="#efe3cc"/><path d="M-10,-12 Q0,-24 10,-12Z" fill="#d4574a"/><circle cx="-3" cy="-16" r="1.4" fill="#fff"/></g>
    <g transform="translate(232 484)"><rect x="-1.5" y="-8" width="3" height="8" fill="#efe3cc"/><path d="M-7,-8 Q0,-17 7,-8Z" fill="#e07a5f"/></g>
    <g fill="#f6e7a4" opacity=".8"><circle cx="300" cy="210" r="2.2"/><circle cx="420" cy="170" r="1.8"/><circle cx="520" cy="250" r="2"/><circle cx="250" cy="300" r="1.6"/></g>`,
};
function PRINT_DEER(): string {
  return `<g fill="#a4683f">
    <ellipse cx="0" cy="-22" rx="20" ry="11"/><rect x="-16" y="-16" width="4" height="22" rx="2"/><rect x="-7" y="-15" width="4" height="22" rx="2"/><rect x="8" y="-16" width="4" height="22" rx="2"/><rect x="14" y="-15" width="4" height="21" rx="2"/>
    <path d="M14,-28 L22,-46 L30,-44 L26,-30Z"/><ellipse cx="27" cy="-46" rx="6" ry="5"/>
    <path d="M24,-50 L20,-62 M24,-50 L28,-63 M28,-51 L34,-60" stroke="#7b4a2c" stroke-width="1.6" fill="none"/>
    <circle cx="29" cy="-47" r="1" fill="#2b1f19"/><g fill="#f4e7cf" opacity=".85"><circle cx="-8" cy="-25" r="1.6"/><circle cx="-1" cy="-27" r="1.6"/><circle cx="6" cy="-24" r="1.6"/></g>
  </g>`;
}

/* ---------------- 3. Down the city streets ---------------- */
const shop = (x: number, w: number, h: number, wall: string, awning: string, shutter: string): string => `<g transform="translate(${x} ${380 - h})">
  <rect width="${w}" height="${h}" fill="${wall}"/>
  <rect x="${w * 0.12}" y="${h * 0.12}" width="${w * 0.3}" height="${h * 0.2}" fill="#f6efe2" opacity=".8"/><rect x="${w * 0.58}" y="${h * 0.12}" width="${w * 0.3}" height="${h * 0.2}" fill="#f6efe2" opacity=".8"/>
  <rect x="${w * 0.1}" y="${h * 0.42}" width="${w * 0.8}" height="${h * 0.1}" rx="3" fill="#f7f0e3"/>
  <path d="M${w * 0.18},${h * 0.47} h${w * 0.18} m${w * 0.06},0 h${w * 0.24} m${w * 0.05},0 h${w * 0.08}" stroke="${awning}" stroke-width="3" stroke-linecap="round" opacity=".85"/>
  <path d="M0,${h * 0.55} H${w} L${w - 6},${h * 0.66} H6Z" fill="${awning}"/>
  <g fill="#fff" opacity=".45">${[0.15, 0.4, 0.65].map((f) => `<rect x="${w * f}" y="${h * 0.55}" width="${w * 0.1}" height="${h * 0.11}"/>`).join('')}</g>
  <rect x="${w * 0.12}" y="${h * 0.66}" width="${w * 0.76}" height="${h * 0.34}" fill="${shutter}"/>
</g>`;
const scene3: Omit<StoryScene, 'id' | 'caption' | 'wash'> = {
  back: `<rect width="800" height="500" fill="url(#s3Sky)"/>
    <g fill="#e6cdb3" opacity=".8"><rect x="20" y="120" width="90" height="260"/><rect x="640" y="100" width="120" height="280"/><rect x="380" y="150" width="70" height="230"/></g>
    ${shop(0, 150, 220, '#e8b98a', '#c9614a', '#7c5a48')}${shop(150, 130, 250, '#d9c79a', '#3f8d88', '#5f4a40')}${shop(280, 150, 200, '#e9a98f', '#e3a83f', '#6c4f45')}
    ${shop(430, 140, 240, '#cfd6b8', '#b5473c', '#4e5a56')}${shop(570, 150, 210, '#ebc893', '#5b7fa6', '#6d5546')}${shop(720, 110, 260, '#e4b6a1', '#3f8d88', '#5c4a42')}
    <path d="M0,118 Q200,160 400,130 T800,128" fill="none" stroke="#7a5b45" stroke-width="1.4"/>
    <g>${Array.from({ length: 22 }, (_, i) => { const x = 10 + i * 37; const y = 128 + Math.sin(i * 0.55) * 14 + (i % 2) * 4; return `<circle cx="${x}" cy="${y + 8}" r="5.5" fill="${i % 3 ? '#f2a234' : '#e5762e'}"/><circle cx="${x}" cy="${y + 18}" r="4.5" fill="${i % 2 ? '#f2a234' : '#f5c242'}"/>`; }).join('')}</g>
    <path d="M0,70 Q300,100 800,64 M0,84 Q420,118 800,90" fill="none" stroke="#6e5546" stroke-width="1.2" opacity=".6"/>
    <rect x="0" y="380" width="800" height="120" fill="#d9c7ad"/><path d="M0,392 H800" stroke="#c9b394" stroke-width="4"/>
    <g transform="translate(46 392)"><path d="M-4,0 Q0,-80 -8,-150 M0,-100 Q20,-130 40,-140" stroke="#6b4a36" stroke-width="9" fill="none" stroke-linecap="round"/>
      <g fill="#d9573e"><ellipse cx="-10" cy="-170" rx="60" ry="36"/><ellipse cx="40" cy="-150" rx="44" ry="28"/></g><g fill="#7da36d" opacity=".9"><ellipse cx="-30" cy="-150" rx="30" ry="14"/><ellipse cx="54" cy="-136" rx="22" ry="10"/></g>
      <g fill="#f08a5d">${[[-30, -184], [0, -176], [20, -160], [50, -158], [-14, -160]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="5"/>`).join('')}</g></g>`,
  mid: `<g transform="translate(150 430)">
      <ellipse cx="60" cy="8" rx="80" ry="8" fill="#3a2a20" opacity=".15"/>
      <path d="M0,0 L2,-52 L116,-52 L118,0Z" fill="#f2c230"/>
      <path d="M0,0 L118,0 L118,-16 L0,-16Z" fill="#3f7f4e"/>
      <path d="M-2,-50 Q0,-100 58,-102 Q116,-100 120,-50Z" fill="#2f2a25"/>
      <path d="M14,-54 Q16,-86 54,-88 L54,-54Z" fill="#cfe3e6" opacity=".9"/><path d="M64,-54 L64,-88 Q102,-86 104,-54Z" fill="#cfe3e6" opacity=".55"/>
      <circle cx="40" cy="-66" r="7" fill="#5a3b2a"/>
      <circle cx="18" cy="2" r="14" fill="#2f2a25"/><circle cx="18" cy="2" r="6" fill="#9a958e"/><circle cx="100" cy="2" r="14" fill="#2f2a25"/><circle cx="100" cy="2" r="6" fill="#9a958e"/>
      <circle cx="-2" cy="-30" r="5" fill="#fff1b8"/>
    </g>
    <g transform="translate(500 432)">
      <rect x="-50" y="-36" width="100" height="10" rx="3" fill="#8b5a3c"/><path d="M-46,-26 L-56,4 M46,-26 L56,4" stroke="#6e4630" stroke-width="6" stroke-linecap="round"/><path d="M-56,4 H56" stroke="#6e4630" stroke-width="4"/>
      <g>${Array.from({ length: 9 }, (_, i) => `<circle cx="${-40 + i * 10}" cy="${-42 - (i % 3) * 3}" r="6" fill="${['#e5762e', '#f5c242', '#d84b6b', '#f2a234'][i % 4]}"/>`).join('')}</g>
      <circle cx="-56" cy="4" r="9" fill="#2f2a25"/><circle cx="56" cy="4" r="9" fill="#2f2a25"/>
    </g>`,
  front: girlBack(650, 474, 1.5) + `<path d="M0,500 L0,470 Q200,462 400,470 T800,468 V500Z" fill="#cdb99d"/>`,
};

/* ---------------- 4. Printed and framed ---------------- */
const scene4: Omit<StoryScene, 'id' | 'caption' | 'wash'> = {
  back: `<rect width="800" height="500" fill="#efe6d6"/>
    <g opacity=".5" stroke="#d9cbb3" stroke-width="2"><path d="M0,120 H800"/><path d="M0,250 H800"/></g>
    <rect x="0" y="400" width="800" height="100" fill="#b98a62"/><path d="M0,400 H800" stroke="#9c7150" stroke-width="5"/>
    <g transform="translate(110 360)"><rect x="-6" y="-80" width="12" height="80" fill="#9c7150"/><ellipse cx="0" cy="-92" rx="40" ry="26" fill="#87a97c"/><ellipse cx="-20" cy="-110" rx="26" ry="20" fill="#9fbf91"/><rect x="-22" y="-10" width="44" height="40" rx="4" fill="#c46f4d"/></g>
    <ellipse cx="400" cy="150" rx="330" ry="210" fill="#fff1cf" opacity=".55"/>`,
  mid: `<g transform="translate(400 248)">
      <path d="M-120,190 L-150,250 M120,190 L150,250 M0,170 L0,250" stroke="#8a5a3a" stroke-width="10" stroke-linecap="round"/>
      <rect x="-134" y="-166" width="268" height="340" rx="3" fill="#5a3b2a"/>
      <rect x="-122" y="-154" width="244" height="316" fill="#7b4f36"/>
      <rect x="-110" y="-142" width="220" height="292" fill="#f6f0e3"/>
      <rect x="-110" y="-142" width="220" height="292" fill="none" stroke="#e5dccb" stroke-width="2"/>
    </g>`,
  photo: true,
  front: `<g transform="translate(400 248)">
      <g transform="translate(46 112)"><rect x="-26" y="-14" width="52" height="28" fill="#fff" stroke="#e3dbcc"/>
        <g fill="#2b1e16">${[[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]].map(([a, b]) => `<rect x="${8 + a * 3}" y="${-9 + b * 3}" width="3" height="3"/>`).join('')}<rect x="12" y="3" width="3" height="3"/><rect x="18" y="0" width="3" height="3"/><rect x="15" y="6" width="3" height="3"/></g>
        <rect x="-20" y="-6" width="22" height="3" fill="#2b1e16" opacity=".7"/><rect x="-20" y="0" width="16" height="2" fill="#2b1e16" opacity=".4"/></g>
    </g>
    <g fill="#f6d27a"><path d="M560,120 l4,10 10,4 -10,4 -4,10 -4,-10 -10,-4 10,-4Z"/><path d="M250,180 l3,7 7,3 -7,3 -3,7 -3,-7 -7,-3 7,-3Z" opacity=".8"/></g>
    ${girlFront(650, 468, 1.45, 'smile')}`,
};

/* ---------------- 5. On a cafe wall ---------------- */
const scene5: Omit<StoryScene, 'id' | 'caption' | 'wash'> = {
  back: `<rect width="800" height="500" fill="url(#s5Wall)"/>
    <rect x="0" y="330" width="800" height="170" fill="#9a6a47"/>
    <path d="M0,330 H800" stroke="#7d5236" stroke-width="5"/>
    <g fill="#8a5d3f" opacity=".5">${Array.from({ length: 9 }, (_, i) => `<rect x="${i * 92}" y="336" width="3" height="164"/>`).join('')}</g>
    <g transform="translate(400 0)"><path d="M0,0 V70" stroke="#3a2b22" stroke-width="2"/><path d="M-26,92 L-14,70 H14 L26,92Z" fill="#3f8d88"/><ellipse cx="0" cy="210" rx="260" ry="200" fill="url(#s5Glow)" opacity=".7"/></g>
    <g transform="translate(150 0)"><path d="M0,0 V50" stroke="#3a2b22" stroke-width="2"/><path d="M-18,66 L-10,50 H10 L18,66Z" fill="#e3a83f"/></g>
    <g transform="translate(660 0)"><path d="M0,0 V58" stroke="#3a2b22" stroke-width="2"/><path d="M-18,74 L-10,58 H10 L18,74Z" fill="#d4574a"/></g>
    <rect x="58" y="150" width="92" height="64" fill="#7b4f36"/><rect x="64" y="156" width="80" height="52" fill="#e6c9a3"/><path d="M64,200 L90,176 L110,194 L124,182 L144,200 V208 H64Z" fill="#b5856a"/>
    <rect x="640" y="140" width="76" height="96" fill="#5a3b2a"/><rect x="646" y="146" width="64" height="84" fill="#cfd9df"/><circle cx="690" cy="172" r="10" fill="#f2c36b"/><path d="M646,230 L670,196 L690,214 L710,190 V230Z" fill="#7f9aa6"/>`,
  mid: `<g transform="translate(400 210)"><rect x="-74" y="-94" width="148" height="186" rx="2" fill="#4a3022"/><rect x="-66" y="-86" width="132" height="170" fill="#f6f0e3"/></g>
    <g transform="translate(400 210)"><rect x="12" y="62" width="40" height="18" fill="#fff" stroke="#e3dbcc"/><rect x="38" y="66" width="10" height="10" fill="#2b1e16" opacity=".85"/></g>`,
  photo: true,
  front: `<g transform="translate(250 470)">
      <rect x="-80" y="-104" width="160" height="12" rx="4" fill="#6e4630"/><rect x="-6" y="-92" width="12" height="92" fill="#5a3826"/>
      <rect x="-50" y="-118" width="16" height="14" rx="3" fill="#f6f0e3"/><path d="M-34,-114 q8,0 8,6 q0,6 -8,6" fill="none" stroke="#f6f0e3" stroke-width="2"/>
      <rect x="36" y="-118" width="16" height="14" rx="3" fill="#d4574a"/>
      <path d="M-42,-130 q4,-8 0,-16 M44,-130 q-4,-8 0,-16" stroke="#fff" stroke-width="1.6" fill="none" opacity=".6"/>
    </g>
    <g transform="translate(150 470)"><rect x="-26" y="-56" width="44" height="8" rx="3" fill="#6e4630"/><path d="M-22,-48 V0 M14,-48 V0" stroke="#6e4630" stroke-width="5"/>
      <path d="M-26,-54 L-22,-110 Q-18,-132 2,-132 Q22,-130 24,-108 L22,-54Z" fill="#5b7fa6"/>
      <g transform="rotate(-14 0 -150)"><circle cx="0" cy="-150" r="18" fill="#8a5a3c"/><path d="M-18,-152 Q-14,-172 4,-170 Q20,-166 18,-150 Q8,-160 -18,-152Z" fill="#2b1f19"/></g>
      <path d="M16,-116 Q40,-110 56,-118" stroke="#5b7fa6" stroke-width="10" stroke-linecap="round" fill="none"/></g>
    <g transform="translate(352 470)"><rect x="-18" y="-56" width="44" height="8" rx="3" fill="#6e4630"/><path d="M-14,-48 V0 M22,-48 V0" stroke="#6e4630" stroke-width="5"/>
      <path d="M-22,-54 L-24,-108 Q-22,-130 -2,-130 Q18,-130 22,-108 L26,-54Z" fill="#d4574a"/>
      <g transform="rotate(12 0 -148)"><circle cx="0" cy="-148" r="18" fill="#b37a55"/><path d="M-20,-146 Q-22,-174 2,-170 Q24,-168 20,-138 Q22,-122 14,-114 Q12,-140 6,-156 Q-6,-160 -20,-146Z" fill="#3a2a22"/></g>
      <path d="M-16,-114 Q-40,-108 -56,-118" stroke="#d4574a" stroke-width="10" stroke-linecap="round" fill="none"/></g>
    ${girlFront(610, 472, 1.5, 'smile')}
    <g transform="translate(740 470)"><rect x="-26" y="-50" width="52" height="50" rx="4" fill="#c46f4d"/><ellipse cx="0" cy="-74" rx="40" ry="34" fill="#6f9a6c"/><ellipse cx="-16" cy="-96" rx="24" ry="20" fill="#87b07c"/></g>
    <g fill="#f6d27a"><path d="M470,110 l3,7 7,3 -7,3 -3,7 -3,-7 -7,-3 7,-3Z"/><path d="M330,96 l3,6 6,3 -6,3 -3,6 -3,-6 -6,-3 6,-3Z" opacity=".8"/></g>`,
};

export type StoryScene = { id: string; caption: string; wash: string; back: string; mid: string; front: string; photo?: boolean };

export const SCENES: StoryScene[] = [
  { id: 's1', caption: 'A girl gets her first camera.', wash: '#e9c98f', ...scene1 },
  { id: 's2', caption: 'She follows the light into the forest.', wash: '#a9c58f', ...scene2 },
  { id: 's3', caption: 'Then down the busy streets of the city.', wash: '#ebb98c', ...scene3 },
  { id: 's4', caption: 'One photograph is printed and framed.', wash: '#e7dcc6', ...scene4 },
  { id: 's5', caption: 'Now it hangs in a café, for everyone to see.', wash: '#e8c48e', ...scene5 },
];
export { DEFS };

