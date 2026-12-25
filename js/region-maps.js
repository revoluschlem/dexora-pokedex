/* ============================================================================
   DEXORA — Interactive Origin-Region Encounter Maps
   Renders 9 stylized cartographic SVG maps (Kanto through Paldea) with exact
   PokéAPI origin-region encounter pins, starter labs, evolution fallbacks,
   and Paldea Scarlet & Violet habitat guides.
   ============================================================================ */

(function () {
  const { REGIONS, formatSlug, escapeHtml } = window.DEX_CONST;

  const STARTER_TOWNS = {
    1: 'pallet-town', 4: 'pallet-town', 7: 'pallet-town',
    152: 'new-bark-town', 155: 'new-bark-town', 158: 'new-bark-town',
    252: 'littleroot-town', 255: 'littleroot-town', 258: 'littleroot-town',
    387: 'twinleaf-town', 390: 'twinleaf-town', 393: 'twinleaf-town',
    495: 'nuvema-town', 498: 'nuvema-town', 501: 'nuvema-town',
    650: 'aquacorde-town', 653: 'aquacorde-town', 656: 'aquacorde-town',
    722: 'iki-town', 725: 'iki-town', 728: 'iki-town',
    810: 'postwick', 813: 'postwick', 816: 'postwick',
    906: 'cabo-poco', 909: 'cabo-poco', 912: 'cabo-poco',
  };

  // Iconic Gen 1-8 special landmarks for non-wild legendaries/mythicals/gifts/fossils
  const SPECIAL_LANDMARKS = {
    133: [['celadon-city', ['Gift (Celadon Mansion)']]],
    137: [['celadon-city', ['Gift (Game Corner)']]],
    138: [['cinnabar-island', ['Revive Helix Fossil']]],
    140: [['cinnabar-island', ['Revive Dome Fossil']]],
    142: [['cinnabar-island', ['Revive Old Amber']]],
    150: [['cerulean-cave', ['Static Encounter']]],
    151: [['pallet-town', ['Mythical Event']]],
    251: [['ilex-forest', ['Shrine Event']]],
    345: [['hoenn-route-111', ['Root Fossil (Mirage Tower)']]],
    347: [['hoenn-route-111', ['Claw Fossil (Mirage Tower)']]],
    385: [['mossdeep-space-center', ['Mythical Event']]],
    386: [['sky-pillar', ['Mythical Event']]],
    408: [['oreburgh-city', ['Skull Fossil (Underground)']]],
    410: [['oreburgh-city', ['Armor Fossil (Underground)']]],
    442: [['sinnoh-route-209', ['Hallowed Tower (Odd Keystone)']]],
    490: [['sunyshore-city', ['Special Egg Event']]],
    491: [['newmoon-island', ['Member Card Event']]],
    492: [['flower-paradise', ['Oak’s Letter Event']]],
    493: [['sinnoh-hall-of-origin-1', ['Azure Flute Event']]],
    494: [['liberty-garden', ['Liberty Pass Event']]],
    647: [['moor-of-icirrus', ['Mythical Event']]],
    648: [['castelia-city', ['Mythical Event']]],
    649: [['p2-laboratory', ['Mythical Event']]],
    719: [['glittering-cave', ['Mythical Event']]],
    720: [['team-flare-secret-hq', ['Mythical Event']]],
    721: [['kalos-route-14', ['Mythical Event']]],
    785: [['ruins-of-conflict', ['Guardian Static']]],
    786: [['ruins-of-life', ['Guardian Static']]],
    787: [['ruins-of-abundance', ['Guardian Static']]],
    788: [['ruins-of-hope', ['Guardian Static']]],
    789: [['lake-of-the-sunne', ['Special Gift']]],
    791: [['altar-of-the-sunne', ['Story Legendary']]],
    792: [['altar-of-the-moone', ['Story Legendary']]],
    800: [['ten-carat-hill', ['Post-Game Legendary']]],
    801: [['hauoli-city', ['QR Scan Gift']]],
    802: [['mt-lanakila', ['Mythical Event']]],
    807: [['hauoli-city', ['Mythical Event']]],
    888: [['slumbering-weald', ['Story Legendary']]],
    889: [['slumbering-weald', ['Story Legendary']]],
    890: [['energy-plant', ['Story Legendary']]],
    891: [['master-dojo', ['Isle of Armor Gift']]],
    892: [['master-dojo', ['Tower of Two Fists']]],
    893: [['forest-of-focus', ['Mythical Event']]],
    894: [['split-decision-ruins', ['Crown Tundra Temple']]],
    895: [['split-decision-ruins', ['Crown Tundra Temple']]],
    896: [['crown-shrine', ['Crown Tundra Story']]],
    897: [['crown-shrine', ['Crown Tundra Story']]],
    898: [['crown-shrine', ['Crown Tundra Story']]],
  };

  // Curated Paldea (Gen 9) locations for notable species (PokéAPI lacks Gen 9 encounter rows)
  const PALDEA_EXACT = {
    984: [['area-zero', ['Paradox (Scarlet)']], ['asado-desert', ['Titan Spot']]],
    985: [['area-zero', ['Paradox (Scarlet)']]],
    986: [['area-zero', ['Paradox (Scarlet)']]],
    987: [['area-zero', ['Paradox (Scarlet)']]],
    988: [['area-zero', ['Paradox (Scarlet)']]],
    989: [['area-zero', ['Paradox (Scarlet)']]],
    990: [['area-zero', ['Paradox (Violet)']], ['asado-desert', ['Titan Spot']]],
    991: [['area-zero', ['Paradox (Violet)']]],
    992: [['area-zero', ['Paradox (Violet)']]],
    993: [['area-zero', ['Paradox (Violet)']]],
    994: [['area-zero', ['Paradox (Violet)']]],
    995: [['area-zero', ['Paradox (Violet)']]],
    1001: [['south-province-area-one', ['Grasswither Shrine']]],
    1002: [['west-province-area-one', ['Icerend Shrine']]],
    1003: [['casseroya-lake', ['Groundblight Shrine']]],
    1004: [['north-province-area-two', ['Firescourge Shrine']]],
    1005: [['area-zero', ['Paradox (Scarlet)']]],
    1006: [['area-zero', ['Paradox (Violet)']]],
    1007: [['cabo-poco', ['Story Partner (Scarlet)']], ['area-zero', ['Bottom Cave']]],
    1008: [['cabo-poco', ['Story Partner (Violet)']], ['area-zero', ['Bottom Cave']]],
    1009: [['area-zero', ['Tera Raid Event']]],
    1010: [['area-zero', ['Tera Raid Event']]],
    1020: [['area-zero', ['Indigo Disk Event']]],
    1021: [['area-zero', ['Indigo Disk Event']]],
    1022: [['area-zero', ['Indigo Disk Event']]],
    1023: [['area-zero', ['Indigo Disk Event']]],
    1024: [['area-zero', ['Underdepths Story']]],
  };

  function getPaldeaBiomeFallback(p) {
    const t0 = p.t[0];
    const map = {
      water: [['casseroya-lake', ['Lake & Shore']], ['south-province-area-six', ['Coastal']]],
      ice: [['glaseado-mountain', ['Snowy Peaks']]],
      ground: [['asado-desert', ['Desert']], ['east-province-area-three', ['Badlands']]],
      rock: [['east-province-area-three', ['Mines & Cliffs']], ['dalizapa-passage', ['Caves']]],
      grass: [['tagtree-thicket', ['Woodland']], ['south-province-area-three', ['Fields']]],
      bug: [['tagtree-thicket', ['Forest']], ['south-province-area-one', ['Meadows']]],
      poison: [['tagtree-thicket', ['Thicket']], ['west-province-area-two', ['Riverside']]],
      fire: [['east-province-area-three', ['Volcanic / Arid']], ['south-province-area-four', ['Cliffs']]],
      dragon: [['north-province-area-one', ['Mountain Ridge']], ['casseroya-lake', ['Islands']]],
      steel: [['east-province-area-three', ['Quarries']], ['north-province-area-two', ['Highlands']]],
      electric: [['east-province-area-two', ['Coastal Plains']], ['west-province-area-one', ['Hills']]],
      fairy: [['north-province-area-three', ['Flower Fields']], ['south-province-area-two', ['Grassland']]],
      psychic: [['dalizapa-passage', ['Mountain Path']], ['east-province-area-one', ['Plains']]],
      ghost: [['glaseado-mountain', ['Night Ruins']], ['south-province-area-five', ['Wetlands']]],
      dark: [['north-province-area-two', ['Bamboo & Cliffs']], ['west-province-area-three', ['Mountains']]],
      fighting: [['north-province-area-two', ['Highlands']], ['west-province-area-one', ['Trails']]],
      flying: [['south-province-area-two', ['Open Skies']], ['north-province-area-one', ['Cliffs']]],
      normal: [['los-platos', ['Starting Fields']], ['south-province-area-one', ['Meadows']]],
    };
    return map[t0] || [['south-province-area-one', ['Paldea Fields']]];
  }

  // Stylized cartographic SVG layers (viewBox 0 0 600 380) for all 9 regions
  const REGION_SVGS = {
    1: {
      name: 'Kanto',
      markup: `
        <path class="rm-land" d="M72 92 L124 72 L226 68 L302 58 L382 64 L424 102 L428 190 L404 256 L364 282 L274 282 L226 276 L194 268 L138 268 L98 258 L62 230 L64 166 Z" />
        <path class="rm-land" d="M148 296 L186 296 L192 326 L154 330 Z" />
        <path class="rm-land" d="M210 302 L242 302 L240 326 L210 324 Z" />
        <path class="rm-ridge" d="M220 96 L266 96 M366 116 L396 138 M96 102 L120 130" />
        <path class="rm-water-patch" d="M254 276 Q290 296 340 278" />
        <rect class="rm-inset-box" x="454" y="206" width="128" height="156" rx="10" />
        <text class="rm-inset-label" x="518" y="220" text-anchor="middle">SEVII ISLANDS</text>
        <path class="rm-land" d="M472 234 L506 226 L510 258 L474 268 Z" />
        <path class="rm-land" d="M518 232 L536 236 L534 264 L516 262 Z" />
        <path class="rm-land" d="M542 238 L566 244 L562 268 L540 264 Z" />
        <path class="rm-land" d="M474 284 L498 286 L496 312 L474 310 Z" />
        <path class="rm-land" d="M512 282 L540 288 L538 320 L512 316 Z" />
        <path class="rm-land" d="M548 282 L568 292 L566 322 L544 318 Z" />
        <path class="rm-land" d="M484 326 L526 328 L522 350 L482 346 Z" />
        <path class="rm-land" d="M544 334 L562 334 L560 350 L544 348 Z" />
        <text class="rm-city-label" x="168" y="108" text-anchor="middle">Pewter</text>
        <text class="rm-city-label" x="310" y="102" text-anchor="middle">Cerulean</text>
        <text class="rm-city-label" x="310" y="160" text-anchor="middle">Saffron</text>
        <text class="rm-city-label" x="262" y="158" text-anchor="middle">Celadon</text>
        <text class="rm-city-label" x="168" y="244" text-anchor="middle">Pallet</text>
        <text class="rm-city-label" x="264" y="260" text-anchor="middle">Fuchsia</text>
        <text class="rm-city-label" x="310" y="204" text-anchor="middle">Vermilion</text>
        <text class="rm-city-label" x="388" y="182" text-anchor="middle">Lavender</text>
        <text class="rm-city-label" x="168" y="344" text-anchor="middle">Cinnabar</text>
      `
    },
    2: {
      name: 'Johto',
      markup: `
        <path class="rm-land" d="M126 112 L212 96 L310 66 L418 76 L486 112 L538 176 L536 226 L494 282 L414 294 L352 296 L320 318 L242 320 L194 300 L186 244 L156 206 L112 192 Z" />
        <path class="rm-land" d="M52 190 L98 190 L102 288 L56 290 Z" />
        <path class="rm-land" d="M98 286 L128 284 L126 312 L96 310 Z" />
        <circle class="rm-lake" cx="356" cy="80" r="14" />
        <path class="rm-ridge" d="M494 176 L532 210 M402 106 L432 132 M296 118 L324 134" />
        <text class="rm-city-label" x="244" y="120" text-anchor="middle">Ecruteak</text>
        <text class="rm-city-label" x="356" y="62" text-anchor="middle">Lake of Rage</text>
        <text class="rm-city-label" x="448" y="124" text-anchor="middle">Blackthorn</text>
        <text class="rm-city-label" x="210" y="224" text-anchor="middle">Goldenrod</text>
        <text class="rm-city-label" x="344" y="178" text-anchor="middle">Violet</text>
        <text class="rm-city-label" x="132" y="170" text-anchor="middle">Olivine</text>
        <text class="rm-city-label" x="78" y="262" text-anchor="middle">Cianwood</text>
        <text class="rm-city-label" x="266" y="314" text-anchor="middle">Azalea</text>
        <text class="rm-city-label" x="468" y="256" text-anchor="middle">New Bark</text>
        <text class="rm-city-label" x="518" y="190" text-anchor="middle">Mt. Silver</text>
      `
    },
    3: {
      name: 'Hoenn',
      markup: `
        <path class="rm-land" d="M54 96 L144 76 L246 86 L342 104 L416 118 L404 166 L362 198 L286 218 L242 222 L222 276 L192 298 L142 302 L94 274 L54 246 Z" />
        <path class="rm-land" d="M84 316 L132 316 L128 348 L82 346 Z" />
        <path class="rm-land" d="M474 150 L526 148 L528 184 L478 186 Z" />
        <path class="rm-land" d="M482 114 L516 114 L512 138 L484 136 Z" />
        <circle class="rm-land" cx="426" cy="216" r="24" />
        <circle class="rm-lake" cx="426" cy="216" r="10" />
        <path class="rm-land" d="M332 280 L372 280 L368 306 L332 304 Z" />
        <path class="rm-land" d="M522 216 L556 220 L554 276 L520 272 Z" />
        <path class="rm-land" d="M500 314 L542 314 L538 340 L498 338 Z" />
        <path class="rm-land" d="M268 326 L306 326 L304 348 L268 348 Z" />
        <path class="rm-ridge" d="M168 124 L196 156 M268 140 L300 116" />
        <text class="rm-city-label" x="68" y="176" text-anchor="middle">Rustboro</text>
        <text class="rm-city-label" x="206" y="186" text-anchor="middle">Mauville</text>
        <text class="rm-city-label" x="286" y="102" text-anchor="middle">Fortree</text>
        <text class="rm-city-label" x="376" y="124" text-anchor="middle">Lilycove</text>
        <text class="rm-city-label" x="498" y="198" text-anchor="middle">Mossdeep</text>
        <text class="rm-city-label" x="426" y="252" text-anchor="middle">Sootopolis</text>
        <text class="rm-city-label" x="162" y="316" text-anchor="middle">Littleroot</text>
        <text class="rm-city-label" x="108" y="362" text-anchor="middle">Dewford</text>
        <text class="rm-city-label" x="536" y="290" text-anchor="middle">Ever Grande</text>
      `
    },
    4: {
      name: 'Sinnoh',
      markup: `
        <path class="rm-land" d="M166 138 L224 62 L294 52 L318 118 L340 166 L396 184 L456 176 L478 214 L452 284 L388 308 L296 312 L252 342 L176 346 L118 326 L122 282 L68 272 L66 238 L128 228 L142 182 Z" />
        <path class="rm-land" d="M362 66 L456 54 L496 92 L488 148 L412 146 L362 124 Z" />
        <path class="rm-land" d="M78 156 L114 156 L112 192 L78 190 Z" />
        <path class="rm-land" d="M62 118 L86 118 L84 140 L62 138 Z" />
        <path class="rm-ridge" d="M242 98 L254 252 M234 146 L264 166" />
        <circle class="rm-lake" cx="126" cy="314" r="9" />
        <circle class="rm-lake" cx="238" cy="76" r="9" />
        <circle class="rm-lake" cx="380" cy="260" r="11" />
        <text class="rm-city-label" x="268" y="46" text-anchor="middle">Snowpoint</text>
        <text class="rm-city-label" x="204" y="156" text-anchor="middle">Eterna</text>
        <text class="rm-city-label" x="286" y="222" text-anchor="middle">Hearthome</text>
        <text class="rm-city-label" x="156" y="250" text-anchor="middle">Jubilife</text>
        <text class="rm-city-label" x="86" y="246" text-anchor="middle">Canalave</text>
        <text class="rm-city-label" x="146" y="340" text-anchor="middle">Twinleaf</text>
        <text class="rm-city-label" x="328" y="302" text-anchor="middle">Pastoria</text>
        <text class="rm-city-label" x="428" y="274" text-anchor="middle">Sunyshore</text>
        <text class="rm-city-label" x="442" y="48" text-anchor="middle">Stark Mt.</text>
      `
    },
    5: {
      name: 'Unova',
      markup: `
        <path class="rm-land" d="M64 218 L118 212 L124 124 L176 58 L314 54 L418 68 L516 58 L528 118 L518 190 L476 238 L496 314 L416 336 L342 292 L316 244 L298 296 L264 294 L252 246 L232 240 L206 286 L152 302 L72 288 Z" />
        <path class="rm-land" d="M218 304 L246 304 L244 328 L218 326 Z" />
        <path class="rm-ridge" d="M180 106 L216 126 M442 170 L476 196 M244 210 L276 226" />
        <text class="rm-city-label" x="292" y="304" text-anchor="middle">Castelia</text>
        <text class="rm-city-label" x="292" y="168" text-anchor="middle">Nimbasa</text>
        <text class="rm-city-label" x="174" y="168" text-anchor="middle">Driftveil</text>
        <text class="rm-city-label" x="134" y="118" text-anchor="middle">Mistralton</text>
        <text class="rm-city-label" x="206" y="70" text-anchor="middle">Icirrus</text>
        <text class="rm-city-label" x="310" y="70" text-anchor="middle">Opelucid</text>
        <text class="rm-city-label" x="498" y="60" text-anchor="middle">Humilau</text>
        <text class="rm-city-label" x="472" y="136" text-anchor="middle">Undella</text>
        <text class="rm-city-label" x="466" y="320" text-anchor="middle">Nuvema</text>
        <text class="rm-city-label" x="86" y="278" text-anchor="middle">Aspertia</text>
      `
    },
    6: {
      name: 'Kalos',
      markup: `
        <path class="rm-land" d="M126 154 L168 82 L292 64 L416 86 L496 168 L472 262 L394 316 L296 328 L194 300 L122 232 Z" />
        <circle class="rm-lake" cx="164" cy="96" r="14" />
        <path class="rm-ridge" d="M352 94 L402 110 M442 162 L472 198 M296 168 L226 112 M296 168 L366 118 M296 168 L224 238 M296 168 L372 236 M296 168 L296 290" />
        <circle class="rm-landmark-dot" cx="296" cy="168" r="10" />
        <text class="rm-city-label" x="296" y="152" text-anchor="middle">Lumiose</text>
        <text class="rm-city-label" x="296" y="308" text-anchor="middle">Aquacorde</text>
        <text class="rm-city-label" x="146" y="200" text-anchor="middle">Cyllage</text>
        <text class="rm-city-label" x="166" y="76" text-anchor="middle">Azure Bay</text>
        <text class="rm-city-label" x="374" y="80" text-anchor="middle">Frost Cavern</text>
        <text class="rm-city-label" x="454" y="242" text-anchor="middle">Victory Rd.</text>
      `
    },
    7: {
      name: 'Alola',
      markup: `
        <path class="rm-land" d="M84 106 L156 96 L176 144 L148 186 L92 178 L78 136 Z" />
        <path class="rm-land" d="M232 76 L334 62 L366 116 L338 158 L254 148 L226 112 Z" />
        <path class="rm-land" d="M404 94 L506 88 L528 154 L496 196 L418 190 L398 142 Z" />
        <path class="rm-land" d="M312 272 L408 242 L456 286 L432 332 L334 328 Z" />
        <rect class="rm-land" x="276" y="176" width="44" height="28" rx="6" />
        <text class="rm-city-label" x="128" y="84" text-anchor="middle">Melemele</text>
        <text class="rm-city-label" x="298" y="52" text-anchor="middle">Akala</text>
        <text class="rm-city-label" x="466" y="78" text-anchor="middle">Ula’ula</text>
        <text class="rm-city-label" x="382" y="346" text-anchor="middle">Poni</text>
        <text class="rm-city-label" x="298" y="218" text-anchor="middle">Aether</text>
      `
    },
    8: {
      name: 'Galar',
      markup: `
        <path class="rm-land" d="M214 48 L334 46 L352 104 L378 158 L352 224 L336 298 L314 352 L218 352 L208 286 L168 184 L194 114 Z" />
        <rect class="rm-inset-box" x="434" y="78" width="142" height="128" rx="10" />
        <text class="rm-inset-label" x="505" y="92" text-anchor="middle">ISLE OF ARMOR</text>
        <path class="rm-land" d="M454 114 L526 106 L552 146 L526 184 L462 178 L448 144 Z" />
        <rect class="rm-inset-box" x="434" y="226" width="142" height="136" rx="10" />
        <text class="rm-inset-label" x="505" y="240" text-anchor="middle">CROWN TUNDRA</text>
        <path class="rm-land" d="M452 258 L536 254 L554 316 L514 348 L466 334 L450 296 Z" />
        <path class="rm-ridge" d="M226 160 L262 160 M284 72 L322 100" />
        <text class="rm-city-label" x="274" y="38" text-anchor="middle">Wyndon</text>
        <text class="rm-city-label" x="276" y="218" text-anchor="middle">Motostoke</text>
        <text class="rm-city-label" x="276" y="266" text-anchor="middle">Wild Area</text>
        <text class="rm-city-label" x="274" y="366" text-anchor="middle">Postwick</text>
        <text class="rm-city-label" x="358" y="196" text-anchor="middle">Hulbury</text>
      `
    },
    9: {
      name: 'Paldea',
      markup: `
        <path class="rm-land" d="M138 92 L264 56 L422 68 L482 128 L466 236 L396 314 L298 332 L182 308 L122 224 Z" />
        <circle class="rm-crater" cx="298" cy="190" r="36" />
        <circle class="rm-lake" cx="190" cy="114" r="22" />
        <path class="rm-ridge" d="M254 106 L342 106 M276 92 L318 92" />
        <text class="rm-city-label" x="298" y="194" text-anchor="middle">Area Zero</text>
        <text class="rm-city-label" x="298" y="84" text-anchor="middle">Glaseado</text>
        <text class="rm-city-label" x="190" y="150" text-anchor="middle">Casseroya</text>
        <text class="rm-city-label" x="148" y="202" text-anchor="middle">Asado</text>
        <text class="rm-city-label" x="298" y="250" text-anchor="middle">Mesagoza</text>
        <text class="rm-city-label" x="288" y="346" text-anchor="middle">Cabo Poco</text>
        <text class="rm-city-label" x="380" y="156" text-anchor="middle">Tagtree</text>
      `
    }
  };

  function getData() {
    return window.REGION_MAPS_DATA || { coords: {}, encounters: {} };
  }

  function formatLocationLabel(slug) {
    if (!slug) return 'Unknown';
    return slug
      .replace(/^(kanto|johto|hoenn|sinnoh|unova|kalos|alola|galar)-/, '')
      .replace(/--/g, ' — ')
      .split('-')
      .map(w => {
        if (w === 'ss') return 'S.S.';
        if (w === 'mt') return 'Mt.';
        if (w === 'p2') return 'P2';
        if (w === 'ns') return "N’s";
        if (w === 'no') return 'No.';
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(' ');
  }

  function resolveHabitat(p, byId) {
    const { encounters } = getData();
    const key = String(p.id);
    const regionId = (p.g >= 1 && p.g <= 9) ? p.g : 1;
    const regionName = (REGIONS[regionId] && REGIONS[regionId].name) || 'Origin Region';

    // 1. Real PokéAPI wild encounters in origin region
    if (encounters[key] && encounters[key].length) {
      return {
        regionId,
        regionName,
        mode: 'wild',
        sourceLabel: `PokéAPI · ${regionName} wild encounters`,
        summary: `Found in ${encounters[key].length} ${encounters[key].length === 1 ? 'location' : 'locations'} across ${regionName}.`,
        entries: encounters[key],
        preEvo: null
      };
    }

    // 2. Starter Pokémon (Gen 1–9)
    if (STARTER_TOWNS[p.id]) {
      return {
        regionId,
        regionName,
        mode: 'starter',
        sourceLabel: `${regionName} Starter`,
        summary: `Chosen as a starter partner in ${formatLocationLabel(STARTER_TOWNS[p.id])}.`,
        entries: [[STARTER_TOWNS[p.id], ['Starter Gift']]],
        preEvo: null
      };
    }

    // 3. Curated Paldea exact landmarks (Paradoxes, Treasures of Ruin, Koraidon/Miraidon, Terapagos)
    if (PALDEA_EXACT[p.id]) {
      return {
        regionId: 9,
        regionName: 'Paldea',
        mode: 'special',
        sourceLabel: 'Scarlet & Violet · Paldea guide',
        summary: `Notable habitat & story encounter spots in Paldea.`,
        entries: PALDEA_EXACT[p.id],
        preEvo: null
      };
    }

    // 4. Special Gen 1-8 landmarks (Fossils, Legendaries, Mythicals, Gifts)
    if (SPECIAL_LANDMARKS[p.id]) {
      return {
        regionId,
        regionName,
        mode: 'special',
        sourceLabel: `${regionName} special encounter`,
        summary: `Not found in standard wild grass — obtained via special encounter, fossil revival, or event in ${regionName}.`,
        entries: SPECIAL_LANDMARKS[p.id],
        preEvo: null
      };
    }

    // 5. Walk up evolution chain to find where to catch pre-evolution in origin region
    let cur = p;
    let guard = 0;
    while (cur && cur.pf && guard < 4) {
      const parent = byId.get(cur.pf);
      if (!parent) break;
      const pk = String(parent.id);
      if (encounters[pk] && encounters[pk].length) {
        const pRegId = (parent.g >= 1 && parent.g <= 9) ? parent.g : regionId;
        const pRegName = (REGIONS[pRegId] && REGIONS[pRegId].name) || regionName;
        return {
          regionId: pRegId,
          regionName: pRegName,
          mode: 'evo',
          sourceLabel: `Evolution · showing ${parent.n} habitats`,
          summary: `No wild spawns in ${regionName}. Evolve from ${parent.n} (dashed amber pins below).`,
          entries: encounters[pk],
          preEvo: parent
        };
      }
      if (STARTER_TOWNS[parent.id]) {
        const pRegId = (parent.g >= 1 && parent.g <= 9) ? parent.g : regionId;
        const pRegName = (REGIONS[pRegId] && REGIONS[pRegId].name) || regionName;
        return {
          regionId: pRegId,
          regionName: pRegName,
          mode: 'evo',
          sourceLabel: `Starter evolution · ${pRegName}`,
          summary: `Evolve from starter ${parent.n}, received in ${formatLocationLabel(STARTER_TOWNS[parent.id])}.`,
          entries: [[STARTER_TOWNS[parent.id], ['Starter Gift']]],
          preEvo: parent
        };
      }
      cur = parent;
      guard++;
    }

    // 6. Gen 9 Paldea biome guide fallback (PokéAPI lacks Gen 9 encounter rows yet)
    if (p.g === 9) {
      return {
        regionId: 9,
        regionName: 'Paldea',
        mode: 'biome',
        sourceLabel: 'Scarlet & Violet · biome guide',
        summary: `PokéAPI has not indexed exact Paldea spawns yet — showing typical ${p.t.map(formatSlug).join('/')} habitat zones in Paldea.`,
        entries: getPaldeaBiomeFallback(p),
        preEvo: null
      };
    }

    // 7. Truly no wild origin-region spawns (e.g., Hisui-exclusive evolutions / event-only)
    return {
      regionId,
      regionName,
      mode: 'none',
      sourceLabel: `${regionName} · Special / Evolution`,
      summary: `Not found in standard wild encounters in ${regionName}. Typically obtained through special evolution, Hisui transfer, trade, or event.`,
      entries: [],
      preEvo: null
    };
  }

  function renderRegionMapHtml(p, byId) {
    const { coords } = getData();
    const hab = resolveHabitat(p, byId);
    const regSvg = REGION_SVGS[hab.regionId] || REGION_SVGS[1];
    const validEntries = hab.entries.filter(([slug]) => Array.isArray(coords[slug]));
    const isDashed = hab.mode === 'evo' || hab.mode === 'biome';

    const pinsHtml = validEntries.map(([slug, methods], idx) => {
      const [x, y] = coords[slug];
      const label = formatLocationLabel(slug);
      const methodStr = (methods && methods.length) ? methods.join(', ') : '';
      return `
        <g class="rm-pin${isDashed ? ' is-alt' : ''}" data-pin-idx="${idx}" transform="translate(${x}, ${y})" role="button" tabindex="0" aria-label="${escapeHtml(label)}${methodStr ? ` (${escapeHtml(methodStr)})` : ''}">
          <circle class="rm-pin-pulse" r="10" />
          <circle class="rm-pin-ring" r="7" />
          <circle class="rm-pin-core" r="3.6" />
        </g>`;
    }).join('');

    const visibleChips = validEntries.slice(0, 12);
    const extraCount = validEntries.length - visibleChips.length;

    const chipsHtml = validEntries.length ? `
      <div class="rm-chips" data-rm-chips>
        ${validEntries.map(([slug, methods], idx) => {
          const label = formatLocationLabel(slug);
          const methodStr = (methods && methods.length) ? methods[0] : '';
          const hiddenCls = idx >= 12 ? ' is-extra' : '';
          return `
            <button class="rm-chip${isDashed ? ' is-alt' : ''}${hiddenCls}" type="button" data-pin-idx="${idx}">
              <span class="rm-chip-dot" aria-hidden="true"></span>
              <span class="rm-chip-name">${escapeHtml(label)}</span>
              ${methodStr ? `<span class="rm-chip-method">${escapeHtml(methodStr)}</span>` : ''}
            </button>`;
        }).join('')}
        ${extraCount > 0 ? `<button class="rm-chip-more" type="button" data-rm-more>+${extraCount} more</button>` : ''}
      </div>` : '';

    const preEvoBtn = hab.preEvo
      ? `<button class="rm-evo-jump" type="button" data-rm-evo="${hab.preEvo.id}">View ${escapeHtml(hab.preEvo.n)} →</button>`
      : '';

    const defaultTip = validEntries.length
      ? `${formatLocationLabel(validEntries[0][0])}${validEntries[0][1]?.length ? ` · ${validEntries[0][1].join(', ')}` : ''}`
      : `${hab.regionName} Region`;

    return `
      <div class="detail-block rm-block" data-rm-root>
        <h4 class="rm-heading">
          <span>Where to Find in ${escapeHtml(hab.regionName)}</span>
          <span class="rm-source-tag">${escapeHtml(hab.sourceLabel)}</span>
        </h4>
        <div class="rm-summary-row">
          <p class="rm-summary">${escapeHtml(hab.summary)}</p>
          ${preEvoBtn}
        </div>
        <div class="rm-canvas-wrap">
          <svg class="rm-svg" viewBox="0 0 600 380" role="img" aria-label="Map of ${escapeHtml(hab.regionName)} showing where to find ${escapeHtml(p.n)}">
            <g class="rm-grid" aria-hidden="true">
              <line x1="0" y1="95" x2="600" y2="95" />
              <line x1="0" y1="190" x2="600" y2="190" />
              <line x1="0" y1="285" x2="600" y2="285" />
              <line x1="150" y1="0" x2="150" y2="380" />
              <line x1="300" y1="0" x2="300" y2="380" />
              <line x1="450" y1="0" x2="450" y2="380" />
            </g>
            ${regSvg.markup}
            <g class="rm-compass" transform="translate(34, 38)" aria-hidden="true">
              <circle r="15" />
              <path d="M0 -10 L3.5 0 L0 10 L-3.5 0 Z" class="rm-compass-n" />
              <text y="-19" text-anchor="middle">N</text>
            </g>
            <g class="rm-pins">${pinsHtml}</g>
          </svg>
          <div class="rm-tooltip" data-rm-tip>${escapeHtml(defaultTip)}</div>
        </div>
        ${chipsHtml}
      </div>`;
  }

  function bindRegionMapInteractions(container, onJumpEvo) {
    const root = container.querySelector('[data-rm-root]');
    if (!root) return;
    const tip = root.querySelector('[data-rm-tip]');
    const pins = Array.from(root.querySelectorAll('.rm-pin'));
    const chips = Array.from(root.querySelectorAll('.rm-chip'));
    const moreBtn = root.querySelector('[data-rm-more]');
    const evoBtn = root.querySelector('[data-rm-evo]');

    const activate = (idx) => {
      pins.forEach(pin => pin.classList.toggle('is-active', pin.dataset.pinIdx === String(idx)));
      chips.forEach(ch => ch.classList.toggle('is-active', ch.dataset.pinIdx === String(idx)));
      const target = pins.find(pin => pin.dataset.pinIdx === String(idx));
      if (target && tip) {
        tip.textContent = target.getAttribute('aria-label') || '';
      }
    };

    pins.forEach(pin => {
      const idx = pin.dataset.pinIdx;
      pin.addEventListener('mouseenter', () => activate(idx));
      pin.addEventListener('click', () => activate(idx));
      pin.addEventListener('focus', () => activate(idx));
    });

    chips.forEach(chip => {
      const idx = chip.dataset.pinIdx;
      chip.addEventListener('mouseenter', () => activate(idx));
      chip.addEventListener('click', () => activate(idx));
      chip.addEventListener('focus', () => activate(idx));
    });

    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        root.classList.add('is-expanded');
        moreBtn.remove();
      });
    }

    if (evoBtn && onJumpEvo) {
      evoBtn.addEventListener('click', () => onJumpEvo(Number(evoBtn.dataset.rmEvo)));
    }

    if (pins.length) activate(0);
  }

  window.REGION_MAPS = {
    renderRegionMapHtml,
    bindRegionMapInteractions
  };
})();
