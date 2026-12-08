// Each template becomes ONE question. Two kinds:
//   • sparql   – a query returning ?item (Wikidata items). Use %NAME% for entities listed in `entities`
//                (resolved by name at run time; the report shows what each name resolved to).
//   • answers  – a fixed list. Strings or { label, title?, aliases?, tier? }. `title` is the English
//                Wikipedia article (used for pageviews/aliases). With tiers:"manual", give each a tier.
// Checks: expect (exact count) or min/max. Prompts must be 20–240 characters (build rule).
// category must be one the app already groups: GEOGRAPHY HISTORY MOVIES MUSIC SPORTS GAMES TECH ...
const SHORT_FILM = "FILTER NOT EXISTS { ?item wdt:P31/wdt:P279* wd:Q24862 }";

export const templates = [
  // ---- Geography / History ----
  { id: "us-states", category: "GEOGRAPHY", prompt: "Name a state in the United States.",
    source: "https://en.wikipedia.org/wiki/U.S._state", expect: 50,
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q35657 . FILTER NOT EXISTS { ?item wdt:P576 ?end } }` },
  { id: "african-countries", category: "GEOGRAPHY", prompt: "Name a country in Africa.",
    source: "https://en.wikipedia.org/wiki/Africa", min: 50, max: 60,
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q3624078 ; wdt:P30 wd:Q15 . FILTER NOT EXISTS { ?item wdt:P576 ?end } }` },
  { id: "us-presidents", category: "HISTORY", prompt: "Name a US president.", people: true,
    source: "https://en.wikipedia.org/wiki/List_of_presidents_of_the_United_States", min: 44, max: 46,
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P39 wd:Q11696 ; wdt:P31 wd:Q5 . }` },

  // ---- Basketball ----
  { id: "nba-teams", category: "SPORTS", prompt: "Name a team in the NBA.", nicknames: true,
    source: "https://en.wikipedia.org/wiki/National_Basketball_Association", min: 28, max: 32,
    entities: { NBA: "National Basketball Association" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P118 wd:%【entity-NBA¦canonical_name=NBA】% . FILTER NOT EXISTS { ?item wdt:P576 ?end } }` },
  { id: "nba-mvp", category: "SPORTS", prompt: "Name a player who has won the NBA MVP award.", people: true,
    source: "https://en.wikipedia.org/wiki/NBA_Most_Valuable_Player_Award", min: 20, max: 60,
    entities: { MVP: "NBA Most Valuable Player Award" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P166 wd:%MVP% ; wdt:P31 wd:Q5 . }` },
  { id: "nba-finals-mvp", category: "SPORTS", prompt: "Name a player who has won NBA Finals MVP.", people: true,
    source: "https://en.wikipedia.org/wiki/NBA_Finals_Most_Valuable_Player_Award", min: 20, max: 60,
    entities: { FMVP: "【entity-NBA Finals Most Valuable Player Award¦canonical_name=NBA】" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P166 wd:%FMVP% ; wdt:P31 wd:Q5 . }` },

  // ---- Football ----
  { id: "ballon-dor-men", category: "SPORTS", prompt: "Name a man who has won the 【entity-Ballon d'Or¦canonical_name=Ballon d'Or】.", people: true,
    source: "https://en.wikipedia.org/wiki/Ballon_d%27Or", min: 20, max: 60,
    entities: { BALLON: "【entity-Ballon d'Or¦canonical_name=Ballon d'Or】" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P166 wd:%BALLON% ; wdt:P31 wd:Q5 . }` },
  { id: "english-league-champions", category: "SPORTS", prompt: "Name a club that has won the English top-flight league title.",
    source: "https://en.wikipedia.org/wiki/List_of_English_football_champions", expect: 24,
    answers: [
      { label: "【entity-Arsenal¦canonical_name=Arsenal】", title: "【entity-Arsenal¦canonical_name=Arsenal】 F.C." }, { label: "【entity-Aston Villa¦canonical_name=Aston Villa】", title: "【entity-Aston Villa¦canonical_name=Aston Villa】 F.C.", aliases: ["Villa"] },
      { label: "【entity-Blackburn Rovers¦canonical_name=Blackburn Rovers】", title: "【entity-Blackburn Rovers¦canonical_name=Blackburn Rovers】 F.C.", aliases: ["Blackburn"] }, { label: "【entity-Burnley¦canonical_name=Burnley】", title: "【entity-Burnley¦canonical_name=Burnley】 F.C." },
      { label: "【entity-Chelsea¦canonical_name=Chelsea】", title: "【entity-Chelsea¦canonical_name=Chelsea】 F.C." }, { label: "【entity-Derby County¦canonical_name=Derby County】", title: "【entity-Derby County¦canonical_name=Derby County】 F.C.", aliases: ["Derby"] },
      { label: "【entity-Everton¦canonical_name=Everton】", title: "【entity-Everton¦canonical_name=Everton】 F.C." }, { label: "【entity-Huddersfield Town¦canonical_name=Huddersfield Town】", title: "【entity-Huddersfield Town¦canonical_name=Huddersfield Town】 A.F.C.", aliases: ["Huddersfield"] },
      { label: "【entity-Ipswich Town¦canonical_name=Ipswich Town】", title: "【entity-Ipswich Town¦canonical_name=Ipswich Town】 F.C.", aliases: ["Ipswich"] }, { label: "【entity-Leeds United¦canonical_name=Leeds United】", title: "【entity-Leeds United¦canonical_name=Leeds United】 F.C.", aliases: ["Leeds"] },
      { label: "【entity-Leicester City¦canonical_name=Leicester City】", title: "【entity-Leicester City¦canonical_name=Leicester City】 F.C.", aliases: ["Leicester"] }, { label: "【entity-Liverpool¦canonical_name=Liverpool】", title: "【entity-Liverpool¦canonical_name=Liverpool】 F.C." },
      { label: "【entity-Manchester City¦canonical_name=Manchester City】", title: "【entity-Manchester City¦canonical_name=Manchester City】 F.C.", aliases: ["Man City"] },
      { label: "【entity-Manchester United¦canonical_name=Manchester United】", title: "【entity-Manchester United¦canonical_name=Manchester United】 F.C.", aliases: ["Man United", "Man Utd"] },
      { label: "【entity-Newcastle United¦canonical_name=Newcastle United】", title: "【entity-Newcastle United¦canonical_name=Newcastle United】 F.C.", aliases: ["Newcastle"] },
      { label: "【entity-Nottingham Forest¦canonical_name=Nottingham Forest】", title: "【entity-Nottingham Forest¦canonical_name=Nottingham Forest】 F.C.", aliases: ["Forest"] }, { label: "Portsmouth", title: "Portsmouth F.C.", aliases: ["Pompey"] },
      { label: "Preston North End", title: "Preston North End F.C.", aliases: ["Preston"] },
      { label: "【entity-Sheffield United¦canonical_name=Sheffield United】", title: "【entity-Sheffield United¦canonical_name=Sheffield United】 F.C.", aliases: ["Sheffield Utd"] },
      { label: "【entity-Sheffield Wednesday¦canonical_name=Sheffield Wednesday】", title: "【entity-Sheffield Wednesday¦canonical_name=Sheffield Wednesday】 F.C.", aliases: ["Sheffield Wed"] }, { label: "Sunderland", title: "Sunderland A.F.C." },
      { label: "Tottenham Hotspur", title: "Tottenham Hotspur F.C.", aliases: ["Tottenham", "Spurs"] },
      { label: "West Bromwich Albion", title: "West Bromwich Albion F.C.", aliases: ["West Brom", "West Bromwich"] },
      { label: "Wolverhampton Wanderers", title: "Wolverhampton Wanderers F.C.", aliases: ["Wolves", "Wolverhampton"] },
    ] },

  // ---- Tennis ----
  { id: "atp-world-no-1", category: "SPORTS", prompt: "Name a man who has been world No. 1 in the ATP singles rankings.", people: true,
    source: "https://en.wikipedia.org/wiki/List_of_ATP_number_1_ranked_singles_tennis_players", expect: 29,
    answers: ["Ilie Năstase", "John Newcombe", "Jimmy Connors", "Björn Borg", "John McEnroe", "Ivan Lendl", "Mats Wilander", "Stefan Edberg",
      "Boris Becker", "Jim Courier", "Pete Sampras", "Andre Agassi", "Thomas Muster", "Marcelo Ríos", "Carlos Moyà", "Yevgeny Kafelnikov",
      "Patrick Rafter", "Marat Safin", "Gustavo Kuerten", "【entity-Lleyton Hewitt¦canonical_name=Lleyton Hewitt】", "【entity-Juan Carlos Ferrero¦canonical_name=Juan Carlos Ferrero】", "Andy Roddick", "【entity-Roger Federer¦canonical_name=Roger Federer】",
      "【entity-Rafael Nadal¦canonical_name=Rafael Nadal】", "【entity-Novak Djokovic¦canonical_name=Novak Djokovic】", "【entity-Andy Murray¦canonical_name=Andy Murray】", "【entity-Daniil Medvedev¦canonical_name=Daniil Medvedev】", "【entity-Carlos Alcaraz¦canonical_name=Carlos Alcaraz】", "【entity-Jannik Sinner¦canonical_name=Jannik Sinner】"] },

  // ---- Movies ----
  { id: "ghibli-films", category: "MOVIES", prompt: "Name a film made by 【entity-Studio Ghibli¦canonical_name=Studio Ghibli】.",
    source: "https://en.wikipedia.org/wiki/Studio_Ghibli", min: 15, max: 40,
    entities: { GHIBLI: "【entity-Studio Ghibli¦canonical_name=Studio Ghibli】" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P272 wd:%GHIBLI% ; wdt:P31/wdt:P279* wd:Q11424 . ${SHORT_FILM} }` },
  { id: "nolan-films", category: "MOVIES", prompt: "Name a film directed by Christopher Nolan.",
    source: "https://en.wikipedia.org/wiki/Christopher_Nolan_filmography", min: 10, max: 16,
    entities: { NOLAN: "Christopher Nolan" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P57 wd:%NOLAN% ; wdt:P31/wdt:P279* wd:Q11424 . ${SHORT_FILM} }` },
  { id: "spielberg-films", category: "MOVIES", prompt: "Name a film directed by Steven Spielberg.",
    source: "https://en.wikipedia.org/wiki/Steven_Spielberg_filmography", min: 25, max: 60,
    entities: { SPIELBERG: "Steven Spielberg" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P57 wd:%SPIELBERG% ; wdt:P31/wdt:P279* wd:Q11424 . ${SHORT_FILM} }` },

  // ---- Music ----
  { id: "beatles-studio-albums", category: "MUSIC", prompt: "Name a studio album by 【entity-The Beatles¦canonical_name=The Beatles】.",
    source: "https://en.wikipedia.org/wiki/The_Beatles_discography", min: 10, max: 20,
    entities: { BEATLES: "【entity-The Beatles¦canonical_name=The Beatles】" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P175 wd:%BEATLES% ; wdt:P31 wd:Q208569 . }` },
  { id: "taylor-swift-studio-albums", category: "MUSIC", prompt: "Name a studio album by 【entity-Taylor Swift¦canonical_name=Taylor Swift】.",
    source: "https://en.wikipedia.org/wiki/Taylor_Swift_albums_discography", min: 10, max: 25,
    entities: { SWIFT: "【entity-Taylor Swift¦canonical_name=Taylor Swift】" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P175 wd:%SWIFT% ; wdt:P31 wd:Q208569 . }` },

  // ---- Games ----
  { id: "mario-kart-games", category: "GAMES", prompt: "Name a game in the Mario Kart series.",
    source: "https://en.wikipedia.org/wiki/Mario_Kart", min: 8, max: 30,
    entities: { MK: "Mario Kart" },
    sparql: `SELECT DISTINCT ?item WHERE { ?item wdt:P179 wd:%【entity-MK¦canonical_name=MK】% . }` },

  // ---- Coding (fixed lists, hand-set tiers) ----
  { id: "python-keywords", category: "TECH", prompt: "Name a reserved keyword in the Python language.", tiers: "manual",
    source: "https://docs.python.org/3/reference/lexical_analysis.html#keywords", expect: 35,
    answers: [
      ...["if", "else", "for", "while", "def", "class", "return", "import", "True", "False", "None", "and", "or", "not"].map((label) => ({ label, tier: 1 })),
      ...["elif", "in", "is", "break", "continue", "try", "except", "from", "as", "with", "pass"].map((label) => ({ label, tier: 2 })),
      ...["lambda", "finally", "raise", "del", "global", "yield", "assert"].map((label) => ({ label, tier: 3 })),
      ...["nonlocal", "async", "await"].map((label) => ({ label, tier: 4 })),
    ] },
  { id: "http-methods", category: "TECH", prompt: "Name a standard HTTP request method.", tiers: "manual",
    source: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Methods", expect: 9,
    answers: [{ label: "GET", tier: 1 }, { label: "POST", tier: 1 }, { label: "PUT", tier: 2 }, { label: "DELETE", tier: 2 },
      { label: "HEAD", tier: 3 }, { label: "PATCH", tier: 3 }, { label: "OPTIONS", tier: 4 }, { label: "CONNECT", tier: 4 }, { label: "TRACE", tier: 4 }] },
];
