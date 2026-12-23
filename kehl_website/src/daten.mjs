// Alle Inhalte der Leistungsseiten. Fakten und Preise stammen von kehl-event.de (Stand der alten Website).
export const FIRMA = { name: 'Kehl Event', mail: 'info@kehl-event.de', mobil: '0170 9320554', tel: '+491709320554', fest: '02208 9910890', telFest: '+4922089910890', url: 'https://www.kehl-event.de/' };

export const LEISTUNGEN = [
  { slug: 'thebarcontainer', was: 'Bar-Container', name: 'TheBarContainer', kurz: 'Die Bar zum Aufklappen, mit Neonlicht und einer Decke voller Gläser.', preis: 'Für drinnen und draußen', img: 'container', alt: 'Der echte Bar-Container von Kehl Event mit Neonschrift', pos: '50% 50%',
    title: 'Bar-Container mieten in Bonn und Köln', desc: 'TheBarContainer ist die mobile Bar von Kehl Event: als Vino & Spritz Bar oder Cocktailbar, mit Barteam, für drinnen und draußen.', h1: 'Klappe auf, die Bar steht',
    text: ['TheBarContainer kommt fertig ausgestattet zu eurem Fest. Klappe auf, Licht an, und die Bar steht. Er passt zu Hochzeit, Firmenfeier, Sommerfest und privaten Feiern.', 'Ihr wählt, was ausgeschenkt wird: Wein und Spritz oder Cocktails. Karte und Ausstattung stimmen wir mit euch ab.'],
    bloecke: [['Vino & Spritz Bar', 'Ausgesuchte Weine, Spritz-Drinks und Aperitifs. Gut für Empfänge und warme Abende.'], ['Cocktailbar', 'Unsere Barkeeper mixen Klassiker und Signature Drinks direkt vor euren Gästen.']],
    drin: ['Voll ausgestattete mobile Bar', 'Barteam', 'Karte nach Absprache', 'Einsatz drinnen und draußen'], bilder: ['container', 'reel_wdr'], link: ['Vino & Spritz Karte ansehen', '../barcontainer-drinks/index.html'] },
  { slug: 'cocktail-catering', was: 'Cocktail-Catering', name: 'Cocktail-Catering', kurz: 'Mobile Bar, Barkeeper, Drinks, Eis und Gläser in einem Paket.', preis: '200 Cocktails: 1.300 € zzgl. MwSt.', img: 'drink_weiss', alt: 'Barkeeper legt Blüten auf einen Cocktail mit weißem Schaum', pos: '50% 45%',
    title: 'Cocktail-Catering in Bonn und Umgebung', desc: 'Mobile Cocktailbar mit Barkeeper, Spirituosen, Eis, Gläsern und Karte. Für 50 bis 2000 Gäste, Auf- und Abbau inklusive.', h1: 'Cocktails, frisch vor euren Augen',
    text: ['Wir bringen die beleuchtete Cocktailbar mit, samt Barkeeper und allem, was in die Gläser kommt. Ihr müsst euch um nichts kümmern.', 'Das geht mit 50 Gästen genauso wie mit 2000.'],
    drin: ['Mobile Cocktailbar', 'Barkeeper für 5 Stunden', 'Säfte und Spirituosen', 'Eiswürfel und Crushed Ice', 'Deko für die Drinks', 'Cocktailgläser', 'Servietten und Strohhalme', 'Cocktailkarte', 'Auf- und Abbau'],
    paket: { name: 'Premium Paket 200', preis: '1.300 €', zusatz: 'zzgl. MwSt.', text: 'Open Bar mit 200 Cocktails nach Wahl, einem Barkeeper für 5 Stunden, der Bar, allen Getränken, Gläsern und Deko.' },
    karte: [['Mit Alkohol', ['Caipirinha', 'Jalapeño Margarita', 'Whisky Sour', 'Strawberry Daiquiri', 'Moscow Mule', 'Lemon Tree', 'The Shallows', 'Raspberry Smash', 'Orange-Rosemary Daiquiri', 'Mai Tai', 'Sex on the Beach']], ['Longdrinks', ['Gin Tonic mit Gurke und Pfeffer', 'Cuba Libre']], ['Ohne Alkohol', ['Ipanema', 'Virgin Sunrise', 'Virgin Swimming Pool', 'Virgin Himbeer Mojito']]], karteTitel: 'Beispielkarte', bilder: ['cocktails', 'red_cocktail', 'bloody_mary'] },
  { slug: 'barista-catering', was: 'Barista-Catering', name: 'Barista-Catering', kurz: 'Eine autarke Kaffeebar mit Barista und Siebträger.', preis: 'Ohne Kaffeelimit', img: 'siebtraeger', alt: 'Schwarze Siebträgermaschine mit Bechern auf der Kaffeebar', pos: '45% 50%',
    title: 'Barista-Catering und mobile Kaffeebar in Bonn', desc: 'Mobile Kaffeebar mit Barista und italienischer Siebträgermaschine für Messe, Tagung und Feier. Auf- und Abbau inklusive.', h1: 'Guter Kaffee, wo ihr ihn braucht',
    text: ['Unser Barista bringt eine italienische Siebträgermaschine mit zwei Gruppen mit. Ihr braucht nur einen normalen Stromanschluss mit 230 Volt.', 'Getrunken wird, so viel ihr wollt: Ein Kaffeelimit gibt es nicht.'],
    drin: ['Barista vor Ort', 'Siebträgermaschine und Mühle', 'Milch, Sojamilch und Mandelmilch', 'Zucker und Süßstoff', 'Auf- und Abbau der ganzen Bar'],
    karte: [['Kaffee', ['Espresso', 'Cappuccino', 'Latte Macchiato', 'Caffè Crema', 'Latte Macchiato mit Karamell', 'Latte Macchiato mit Haselnuss']], ['Tee', ['Grüner Tee', 'Darjeeling', 'Earl Grey', 'Rooibos']]], karteTitel: 'Das steht auf der Karte', bilder: ['latte'] },
  { slug: 'food-catering', was: 'Food-Catering', name: 'Food-Catering', kurz: 'Fingerfood, Buffet oder Menü, so wie es zu eurem Abend passt.', preis: 'Angebot nach Absprache', img: 'vorspeisen', alt: 'Gemüsesticks auf Kräuterdip im Glas auf einem Buffet', pos: '50% 68%',
    title: 'Food-Catering in Bonn und Umgebung', desc: 'Fingerfood, Buffet oder Menü für Firmenfeier, Hochzeit und privates Fest. Euer Angebot stellen wir gemeinsam zusammen.', h1: 'Essen, das zu eurem Abend passt',
    text: ['Wir stellen euer Catering gemeinsam zusammen, vom Fingerfood über das Buffet bis zum Menü.', 'Sagt uns, was ihr euch wünscht und was eure Gäste nicht essen. Darauf gehen wir ein.'],
    drin: ['Fingerfood', 'Buffet', 'Menü', 'Live-Cooking', 'Dessert'], bilder: ['buffet', 'schuesseln'] },
  { slug: 'bbq-catering', was: 'BBQ-Catering', name: 'BBQ-Catering', kurz: 'Live gegrillt und gesmokt, dazu frische Salate und Beilagen.', preis: 'Angebot nach Absprache', img: 'grillen', alt: 'Gäste stehen mit Tellern um einen rauchenden Grill', pos: '62% 50%',
    title: 'BBQ-Catering und Grill-Catering in Bonn', desc: 'BBQ- und Grill-Catering live vor Ort: frisch gegrillt und gesmokt, mit Salaten und Beilagen.', h1: 'Feuer an, Hunger auch',
    text: ['Wir grillen und smoken live bei euch vor Ort. Dazu gibt es frische Salate und Beilagen.', 'Dazu passt eine unserer Bars. Fragt am besten beides zusammen an.'],
    drin: ['Grillen live vor Ort', 'Fleisch aus dem Smoker', 'Frische Salate', 'Frische Beilagen'], bilder: ['salat'] },
  { slug: 'workshops', was: 'Gin-Workshop', name: 'Gin-Workshop', kurz: 'Vier Stunden selbst mixen, mit Fingerfood vom Buffet.', preis: '85 € pro Person', img: 'cocktails', alt: 'Whisky Sour und rosa Gin-Cocktail vor Kehl´s Gin und Kupfershakern', pos: '40% 50%',
    title: 'Gin-Workshop und Cocktailkurs bei euch zu Hause', desc: 'Gin- und Cocktail-Workshop für 8 bis 20 Personen: 4 Stunden mixen, inklusive Essen, 85 € pro Person.', h1: 'Mixen lernen, bei euch zu Hause',
    text: ['Wir zeigen euch, wie aus wenigen Zutaten richtig gute Gin-Drinks werden. Vorher erfahrt ihr, wie Gin gemacht wird und welches Barwerkzeug ihr wirklich braucht.', 'Damit niemand auf leeren Magen mixt, gehört ein rheinisches Fingerfood-Buffet dazu.'],
    drin: ['8 bis 20 Personen', '4 Stunden', 'Fingerfood-Buffet', 'Teilnahme ab 18 Jahren'], paket: { name: 'Gin & Cocktails Workshop', preis: '85 €', zusatz: 'pro Person, inkl. MwSt.', text: 'Workshop, Zutaten und Essen, bei euch zu Hause.' }, bilder: ['workshop', 'gin_echt'] },
  { slug: 'cook-chill', was: 'Cook & Chill', name: 'Cook & Chill', kurz: 'TV-Koch Michael Tack kocht live, Sebastian Kehl mixt dazu.', preis: 'ab 125 € pro Person', img: 'workshop', alt: 'Küche mit vorbereiteter Cocktailstation, Obst und Gläsern', pos: '50% 50%',
    title: 'Cook & Chill: Live-Cooking mit Gin-Cocktails', desc: 'Live-Cooking mit TV-Koch Michael Tack und Gin-Cocktails von Sebastian Kehl. Zwei Pakete, ab 125 € pro Person.', h1: 'Einer kocht, einer mixt',
    text: ['TV-Koch Michael Tack kocht vor euren Gästen, Sebastian Kehl mixt die passenden Gin-Cocktails. Das klappt als Küchenparty, Geschäftsessen oder Familienfeier.'],
    bloecke: [['Gin and Joy, 145 € pro Person', '5 bis 6 Stunden: 3-Gänge-Überraschungsmenü mit passenden Weinen aus der Region, Cocktail-Workshop mit 6 Drinks pro Person und ein Rezeptheft.'], ['Gin and Din, 125 € pro Person', '3 bis 4 Stunden: 6 Gänge Fingerfood, 6 Gin-Cocktails und ein Rezeptheft.']], bilder: ['drink_weiss', 'vorspeisen'] },
];

export const KARTE = {
  wein: [['Weißwein', [['Kallfelz Grauburgunder', 'trocken, Mosel'], ['Kallfelz Weißburgunder „S“', 'trocken, Mosel'], ['Kallfelz Riesling Merler Adler', 'trocken, Mosel'], ['Kallfelz Riesling Hochgewächs', 'trocken, Mosel'], ['Kallfelz Riesling Hochgewächs', 'fruchtig, Mosel']]], ['Rosé', [['Kallfelz Rosé', 'halbtrocken, Pfalz']]], ['Rotwein', [['Kallfelz Portugieser', 'trocken, Pfalz']]], ['Alkoholfrei', [['Kallfelz Riesling alkoholfrei', 'entalkoholisiert, Mosel']]]],
  spritz: ['Aperol Spritz', 'Aperol Spritz alkoholfrei', 'Lillet Wildberry', 'Sarti Spritz', 'Kehl´s Dry Gin & Tonic', 'Kehl´s Mediterranean & Tonic', 'Kehl´s Sloe Gin & Wildberry', 'Kehl´s Sloe Gin & Tonic'],
};

// Echte Beiträge vom Instagram-Profil @kehl_event
export const REELS = [
  ['reel_wdr', 'WDR Sommerfest 2026', 'Cocktails und Kaffee an der Blumenbar', 'Da3X1KGtsEV', 'Blumengeschmückte Bar mit Cocktailkarte unter einem Zeltdach'],
  ['reel_sommerfest_bonn', 'Business-Sommerfest in Bonn', 'Bar, volle Tanzfläche und DJ', 'Dc5jheJO14O', 'Tanzende Gäste in rotem Licht'],
  ['reel_rostock', 'Fachmesse in Rostock', 'Acht Messetage in zwei Wochen', 'Dd6LVKcN_xV', 'Aufgebaute Bar mit Gläsern und Flaschen an einem Messestand'],
  ['reel_live_cooking', 'Live-Cooking und BBQ', 'Unser Buffet im Einsatz', 'DbErpudN_1L', 'Buffet mit Fingerfood und Schriftzug Kehl´s Catering'],
  ['reel_reinartz', 'Küchen-Center Reinartz', 'Event in Oberwinter', 'Dbn1bUVtWwr', 'Schild des Küchen-Centers an einer Hauswand'],
  ['reel_team_2025', 'Unser Team', 'Bei der eigenen Weihnachtsfeier', 'DhOuU05N-Xb', 'Das Team von Kehl Event auf seiner Weihnachtsfeier'],
];

export const FRAGEN = [
  ['Für wie viele Gäste könnt ihr ausschenken?', 'Unsere Cocktailbar bedient 50 Gäste genauso wie 2000. Bei Workshops sind es 8 bis 20 Personen.'],
  ['Was ist beim Cocktail-Catering dabei?', 'Die Bar, Barkeeper für 5 Stunden, Spirituosen, Säfte, Eis, Gläser, Deko, Servietten, Strohhalme und die Karte. Auf- und Abbau gehören dazu.'],
  ['Geht das auch draußen?', 'Ja. Der Bar-Container ist für drinnen und draußen gemacht.'],
  ['Gibt es Drinks ohne Alkohol?', 'Ja, zum Beispiel Ipanema, Virgin Sunrise oder Virgin Himbeer Mojito. An der Spritz Bar gibt es Aperol Spritz und Riesling auch alkoholfrei.'],
  ['Können wir Bar und Essen zusammen buchen?', 'Ja. Wähl im Formular einfach alles aus, was ihr braucht. Wir machen daraus ein Angebot.'],
  ['Was braucht die Kaffeebar vor Ort?', 'Einen Stromanschluss mit 230 Volt. Maschine, Mühle, Milch und Barista bringen wir mit.'],
];
