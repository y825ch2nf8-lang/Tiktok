// Alle Inhalte der Leistungsseiten. Fakten und Preise stammen von kehl-event.de (Stand der alten Website).
export const FIRMA = { name: 'Kehl Event', mail: 'info@kehl-event.de', mobil: '0170 9320554', tel: '+491709320554', fest: '02208 9910890', telFest: '+4922089910890', url: 'https://www.kehl-event.de/' };

export const LEISTUNGEN = [
  { slug: 'thebarcontainer', was: 'Bar-Container', name: 'TheBarContainer', kurz: 'Ein Container, den wir bei euch abstellen und zur Bar aufklappen. Geht drinnen und draußen, als Weinbar oder Cocktailbar.', preis: 'Preis auf Anfrage', img: 'container', mitte: '50% 40%', alt: 'Der aufgeklappte Bar-Container von Kehl Event mit Neonschrift Vino & Spritz Bar',
    title: 'Bar-Container mieten in Bonn und Köln', desc: 'TheBarContainer ist die mobile Bar von Kehl Event: als Vino & Spritz Bar oder Cocktailbar, mit Barteam, für drinnen und draußen.', h1: 'TheBarContainer',
    text: ['TheBarContainer ist eine voll ausgestattete Bar in einem Container. Ihr könnt ihn für Hochzeiten, Firmenfeiern, Sommerfeste und private Feiern mieten.', 'Es gibt ihn als Vino & Spritz Bar oder als Cocktailbar. Was genau ausgeschenkt wird, besprechen wir vorher mit euch.'],
    bloecke: [['Vino & Spritz Bar', 'Weine von Mosel und Pfalz, Spritz und Aperitifs. Passt gut zu Empfängen.'], ['Cocktailbar', 'Klassiker und eigene Drinks, gemixt von unseren Barkeepern.']],
    drin: ['Voll ausgestattete mobile Bar', 'Barteam', 'Karte nach Absprache', 'Einsatz drinnen und draußen'], bilder: ['inside', 'reel_wdr'], link: ['Vino & Spritz Karte ansehen', '../barcontainer-drinks/index.html'] },
  { slug: 'cocktail-catering', was: 'Cocktail-Catering', name: 'Cocktail-Catering', kurz: 'Beleuchtete Bar, Barkeeper für 5 Stunden, Getränke, Eis und Gläser. Ihr müsst euch um nichts kümmern.', preis: '200 Cocktails für 1.300 € zzgl. MwSt.', img: 'gin_drink', mitte: '50% 42%', alt: 'Rosa Gin-Cocktail im Kehl´s-Glas vor Kupfershaker und Ginflasche',
    title: 'Cocktail-Catering in Bonn und Umgebung', desc: 'Mobile Cocktailbar mit Barkeeper, Spirituosen, Eis, Gläsern und Karte. Für 50 bis 2000 Gäste, Auf- und Abbau inklusive.', h1: 'Cocktail-Catering',
    text: ['Ihr bekommt von uns ein Gesamtpaket: die beleuchtete Cocktailbar, Barkeeper, Säfte, Spirituosen, Eis und Gläser.', 'Unsere Bars könnt ihr für Veranstaltungen aller Art buchen, egal ob mit 50 oder 2000 Gästen. Wenn ihr eine andere Pauschale braucht, ruft uns einfach an.'],
    drin: ['Mobile Cocktailbar', 'Barkeeper für 5 Stunden', 'Säfte und Spirituosen', 'Eiswürfel und Crushed Ice', 'Deko für die Drinks', 'Cocktailgläser', 'Servietten und Strohhalme', 'Cocktailkarte', 'Auf- und Abbau'],
    paket: { name: 'Premium Paket 200', preis: '1.300 €', zusatz: 'zzgl. MwSt.', text: 'Open Bar mit 200 Cocktails nach Wahl, einem Barkeeper für 5 Stunden, der Bar, allen Getränken, Gläsern und Deko.' },
    karte: [['Mit Alkohol', ['Caipirinha', 'Jalapeño Margarita', 'Whisky Sour', 'Strawberry Daiquiri', 'Moscow Mule', 'Lemon Tree', 'The Shallows', 'Raspberry Smash', 'Orange-Rosemary Daiquiri', 'Mai Tai', 'Sex on the Beach']], ['Longdrinks', ['Gin Tonic mit Gurke und Pfeffer', 'Cuba Libre']], ['Ohne Alkohol', ['Ipanema', 'Virgin Sunrise', 'Virgin Swimming Pool', 'Virgin Himbeer Mojito']]], karteTitel: 'Beispielkarte', bilder: ['drink_weiss', 'gin_drink', 'red_cocktail'] },
  { slug: 'barista-catering', was: 'Barista-Catering', name: 'Barista-Catering', kurz: 'Kaffeebar mit Barista und Siebträgermaschine. Braucht nur eine normale Steckdose.', preis: 'Kein Limit bei der Zahl der Kaffees', img: 'siebtraeger', mitte: '50% 45%', alt: 'Schwarze Siebträgermaschine mit Bechern auf der Kaffeebar',
    title: 'Barista-Catering und mobile Kaffeebar in Bonn', desc: 'Mobile Kaffeebar mit Barista und italienischer Siebträgermaschine für Messe, Tagung und Feier. Auf- und Abbau inklusive.', h1: 'Barista-Catering',
    text: ['Wir kommen mit Barista, Mühle und einer italienischen Siebträgermaschine mit zwei Gruppen. Vor Ort brauchen wir einen Stromanschluss mit 230 Volt.', 'Ihr und eure Gäste könnt so viel Kaffee trinken, wie ihr wollt. Ein Limit gibt es nicht.'],
    drin: ['Barista vor Ort', 'Siebträgermaschine und Mühle', 'Milch, Sojamilch und Mandelmilch', 'Zucker und Süßstoff', 'Auf- und Abbau der ganzen Bar'],
    karte: [['Kaffee', ['Espresso', 'Cappuccino', 'Latte Macchiato', 'Caffè Crema', 'Latte Macchiato mit Karamell', 'Latte Macchiato mit Haselnuss']], ['Tee', ['Grüner Tee', 'Darjeeling', 'Earl Grey', 'Rooibos']]], karteTitel: 'Das steht auf der Karte', bilder: ['siebtraeger', 'latte'] },
  { slug: 'food-catering', was: 'Food-Catering', name: 'Food-Catering', kurz: 'Fingerfood, Buffet, Menü oder Live-Cooking. Was es gibt, stellen wir mit euch zusammen.', preis: 'Preis auf Anfrage', img: 'buffet', mitte: '50% 72%', alt: 'Warmes Buffet mit Chafing-Dishes und Tellerstapeln vor einem Industriefenster',
    title: 'Food-Catering in Bonn und Umgebung', desc: 'Fingerfood, Buffet oder Menü für Firmenfeier, Hochzeit und privates Fest. Euer Angebot stellen wir gemeinsam zusammen.', h1: 'Food-Catering',
    text: ['Das Essen stellen wir gemeinsam mit euch zusammen, vom Fingerfood über das Buffet bis zum Menü.', 'Sagt uns bitte früh, ob jemand etwas nicht verträgt oder nicht isst. Dann planen wir das ein.'],
    drin: ['Fingerfood', 'Buffet', 'Menü', 'Live-Cooking', 'Dessert'], bilder: ['vorspeisen', 'buffet', 'schuesseln'] },
  { slug: 'bbq-catering', was: 'BBQ-Catering', name: 'BBQ-Catering', kurz: 'Wir grillen und smoken bei euch vor Ort. Dazu gibt es Salate und Beilagen.', preis: 'Preis auf Anfrage', img: 'salat', alt: 'Teller mit gegrilltem Fleisch, Pilzen und buntem Salat',
    title: 'BBQ-Catering und Grill-Catering in Bonn', desc: 'BBQ- und Grill-Catering live vor Ort: frisch gegrillt und gesmokt, mit Salaten und Beilagen.', h1: 'BBQ-Catering',
    text: ['Wir bauen Grill und Smoker bei euch auf und machen alles frisch vor Ort. Dazu gibt es Salate und Beilagen.', 'Viele Drinks passen gut dazu. Wenn ihr auch eine Bar braucht, fragt am besten gleich beides an.'],
    drin: ['Grillen live vor Ort', 'Fleisch aus dem Smoker', 'Frische Salate', 'Frische Beilagen'], bilder: ['salat', 'reel_live_cooking'] },
  { slug: 'workshops', was: 'Gin-Workshop', name: 'Gin-Workshop', kurz: 'Vier Stunden bei euch zu Hause, für 8 bis 20 Leute. Fingerfood ist dabei.', preis: '85 € pro Person', img: 'workshop', alt: 'Küche mit vorbereiteter Cocktailstation, Obst und Gläsern',
    title: 'Gin-Workshop und Cocktailkurs bei euch zu Hause', desc: 'Gin- und Cocktail-Workshop für 8 bis 20 Personen: 4 Stunden mixen, inklusive Essen, 85 € pro Person.', h1: 'Gin- und Cocktail-Workshop',
    text: ['Ihr lernt, wie man mit wenigen Zutaten gute Drinks mit Gin mixt. Vorher erzählen wir, wie Gin hergestellt wird und welches Barzubehör sich für zu Hause lohnt.', 'Dazu gibt es ein rheinisches Fingerfood-Buffet.'],
    drin: ['8 bis 20 Personen', '4 Stunden', 'Fingerfood-Buffet', 'Teilnahme ab 18 Jahren'], paket: { name: 'Gin & Cocktails Workshop', preis: '85 €', zusatz: 'pro Person, inkl. MwSt.', text: 'Workshop, Zutaten und Essen, bei euch zu Hause.' }, bilder: ['workshop', 'gin_echt'] },
  { slug: 'cook-chill', was: 'Cook & Chill', name: 'Cook & Chill', kurz: 'TV-Koch Michael Tack kocht live, Sebastian mixt dazu die Gin-Cocktails.', preis: 'ab 125 € pro Person', img: 'drink_weiss', mitte: '50% 42%', alt: 'Weißer Cocktail mit Blüten und ein roter Drink auf der Barmatte',
    title: 'Cook & Chill: Live-Cooking mit Gin-Cocktails', desc: 'Live-Cooking mit TV-Koch Michael Tack und Gin-Cocktails von Sebastian Kehl. Zwei Pakete, ab 125 € pro Person.', h1: 'Cook & Chill',
    text: ['TV-Koch Michael Tack kocht vor euren Gästen, Sebastian Kehl mixt dazu Gin-Cocktails. Das geht als Küchenparty, Geschäftsessen oder Familienfeier.'],
    bloecke: [['Gin and Joy, 145 € pro Person', '5 bis 6 Stunden: 3-Gänge-Überraschungsmenü mit passenden Weinen aus der Region, Cocktail-Workshop mit 6 Drinks pro Person und ein Rezeptheft.'], ['Gin and Din, 125 € pro Person', '3 bis 4 Stunden: 6 Gänge Fingerfood, 6 Gin-Cocktails und ein Rezeptheft.']], bilder: ['drink_weiss', 'workshop'] },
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
  ['reel_live_cooking', 'Live-Cooking und BBQ', 'Unser Buffet', 'DbErpudN_1L', 'Buffet mit Fingerfood und Schriftzug Kehl´s Catering'],
  ['reel_reinartz', 'Küchen-Center Reinartz', 'Event in Oberwinter', 'Dbn1bUVtWwr', 'Schild des Küchen-Centers an einer Hauswand'],
  ['reel_team_2025', 'Unser Team', 'Bei der eigenen Weihnachtsfeier', 'DhOuU05N-Xb', 'Das Team von Kehl Event auf seiner Weihnachtsfeier'],
];

export const FRAGEN = [
  ['Für wie viele Gäste könnt ihr ausschenken?', 'Die Cocktailbar geht mit 50 Gästen und auch mit 2000. Workshops gehen mit 8 bis 20 Personen.'],
  ['Was ist beim Cocktail-Catering dabei?', 'Die Bar, Barkeeper für 5 Stunden, Spirituosen, Säfte, Eis, Gläser, Deko, Servietten, Strohhalme und die Karte. Auf- und Abbau gehören dazu.'],
  ['Geht das auch draußen?', 'Ja, der Bar-Container ist für drinnen und draußen gedacht.'],
  ['Gibt es Drinks ohne Alkohol?', 'Ja, zum Beispiel Ipanema, Virgin Sunrise oder Virgin Himbeer Mojito. An der Spritz Bar gibt es Aperol Spritz und Riesling auch alkoholfrei.'],
  ['Können wir Bar und Essen zusammen buchen?', 'Ja. Kreuzt im Formular einfach alles an, was ihr braucht.'],
  ['Was braucht die Kaffeebar vor Ort?', 'Einen Stromanschluss mit 230 Volt. Maschine, Mühle, Milch und Barista bringen wir mit.'],
];
