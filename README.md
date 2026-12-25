# Dexora — Interactive National Pokédex

A sleek, responsive National Pokédex web app covering **all 1,025 Pokémon** from Kanto to Paldea (Generations I–IX).

**Live Site:** https://revoluschlem.github.io/dexora-pokedex/

## Features
- **Searchable Database (1,025 Species)** — Instant search by name, Pokédex number, ability, or genus, plus filters for Region, up to 2 combined Types, Category (Legendary, Mythical, Starter, Baby), and sorting by Dex #, Name, BST, HP, Attack, Sp. Atk, Defense, or Speed.
- **Pokémon of the Day** — Deterministically rotates to a different Pokémon every calendar day based on your local date, with quick stats, Shiny toggle, cry audio, and subtle 3D parallax artwork.
- **Detailed Entry Modal** — Official artwork, Shiny form, cry audio, flavor text, height/weight, habitat, capture rate, abilities, animated Base Stats (**Bars / Radar SVG** toggle + percentile vs. all 1,025 species), defensive type effectiveness matrix, clickable evolution chains (including branching lines like Eevee), and live level-up moves from PokéAPI.
- **Trainer Profiles (Link, Rylo, Daddy & Mommy)** — Starts with a 4-digit PIN-protected profile selection screen featuring **Link** (Pikachu), **Rylo** (Grookey), **Daddy** (Arcanine), and **Mommy** (Espurr). Switch profiles anytime from the header.
- **6-Pokémon Party Builder** — Add Pokémon from any detail page or the dedicated **Party** tab (max 6 per trainer, with a swap/remove prompt if you try to add a 7th). Reorder slots, pick a Lead, inspect team BST/speed/type coverage/shared weaknesses, and sync automatically across devices with Firebase Cloud Firestore.
- **20-Second Party Battles (Any 2 Trainers)** — Choose any two trainers' parties to battle in a full sequential team battle with a 20-second animated 1280×720 HTML5 Canvas simulation, live Pokéball party counters, switch-in animations, rematch badges, MVP tracking, and play-by-play log.
- **Who Would Win Predictor (1v1)** — Select any two Pokémon to compute win probability and factor-by-factor reasoning (STAB type matchups, physical/special offense vs. bulk, speed initiative, and Base Stat Totals) with head-to-head stat bars and a 10-second animated battle.
- **Light & Dark Mode** — Smooth, high-contrast theme toggle persisted in `localStorage`.

## Run Locally
Serve the folder with any static HTTP server, or open `dexora-standalone.html` directly in a browser:

```bash
python3 -m http.server 4173
```

## Credits
Pokémon data, artwork, cries, and live move data are sourced from [PokéAPI](https://pokeapi.co/). Pokémon is © Nintendo / Game Freak / Creatures Inc.
