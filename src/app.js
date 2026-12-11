const main = document.getElementById('main');
document.querySelector(".skip")?.addEventListener("click", e => { e.preventDefault(); main.focus(); });
const fb = 'https://www.facebook.com/profile.php?id=100094159502968';
const yt = 'https://www.youtube.com/@travelthebackroads';
const brendaUrl = 'https://bguida.dreamvacations.com/home-page';
// The six travel stories that end with the Book with Brenda card (not Travel with a Purpose).
const storyRoutes = ['/ten-suitcases', '/falkirk-wheel', '/tsa-precheck', '/longwood-gardens', '/epcot', '/norway'];
const brendaCard = () => `<section class="wrap"><aside class="brenda-card" aria-labelledby="brenda-card-title"><img src="assets/brenda-headshot.jpg" alt="Brenda Guida" width="400" height="400" loading="lazy" decoding="async"><div><span class="meta">BOOK WITH BRENDA</span><h2 id="brenda-card-title">Let Brenda plan your next trip</h2><p>Brenda is an independent travel advisor with Dream Vacations.</p><a class="button" href="${brendaUrl}" target="_blank" rel="noopener">BOOK WITH BRENDA ↗</a></div></aside></section>`;
const intro = (label, title, description = '') => `<section class="page-top"><div class="wrap"><p class="eyebrow">${label}</p><h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</div></section>`;
const sarandePhotos = [{
    "src": "assets/sarande.jpg",
    "alt": "Clear water and shoreline rocks overlooking Sarandë’s hillside buildings and bay",
    "caption": "Clear water along the bay"
}, {
    "src": "assets/sarande-waterfront.jpg",
    "alt": "Sarandë’s waterfront buildings and blue café umbrellas beside the calm bay",
    "caption": "Along the waterfront"
}, {
    "src": "assets/sarande-harbor-boat.jpg",
    "alt": "A dark wooden tour boat moored in Sarandë’s harbor beneath a cloudy sky",
    "caption": "A boat in the harbor"
}];
const storyCard = () => `<article class="feature"><img src="assets/sarande-harbor-boat.jpg" alt="A wooden tour boat in Sarandë’s harbor" width="1210" height="911" loading="lazy" decoding="async"><div class="feature-copy"><span class="meta">Albania · Our travel journal</span><h3><a href="#/ten-suitcases">Ten suitcases.<br>One new beginning.</a></h3><p>We sold almost everything, hugged our family goodbye, and headed for Albania. A week on an air mattress may have helped with the timing.</p><a class="text-link" href="#/ten-suitcases">Read our Sarandë story →</a></div></article>`;
const norwayCard = () => `<article class="norway-destination"><a href="#/norway" aria-label="Read our Norway story"><img src="assets/norway/norway.jpg" alt="Mountains and a fjord from our Norway trip" width="206" height="206"></a><div><span class="meta">Europe · Norway</span><h3><a href="#/norway">Norway, one adventure at a time.</a></h3><p>Two weeks in Oslo, two weeks near Bergen, a missing passport, and Team USA’s glacier debut. Beautiful views—with a very well-earned pizza at the end.</p><a class="text-link" href="#/norway">Read our Norway story →</a></div></article>`;
const epcotCard = () => `<article class="feature epcot-card"><img src="assets/epcot/spaceship-earth-at-night.png" alt="Spaceship Earth glowing against the night sky at EPCOT"><div class="feature-copy"><span class="meta">United States · Florida · EPCOT</span><h3><a href="#/epcot">EPCOT: Where Our Appetite for Travel May Have Begun</a></h3><p>A festival passport, a plastic fork, and the beginning of a much bigger appetite for the world. Brenda shares the food, family memories, and little boat ride that keep bringing her back.</p><a class="text-link" href="#/epcot">Read our EPCOT story →</a></div></article>`;
const longwoodCard = () => `<article class="feature longwood-card"><img loading="lazy" src="assets/longwood/01-main-conservatory.jpg" alt="Flowers and green lawns beneath the glass roof at Longwood Gardens"><div class="feature-copy"><span class="meta">United States · Pennsylvania · Longwood Gardens</span><h3><a href="#/longwood-gardens">Longwood Gardens: My Happy Place, in Every Season</a></h3><p>A decade of family memories, spectacular fountains, Christmas magic, and a bathroom detour worth making. Brenda shares the garden that always helped her recharge.</p><a class="text-link" href="#/longwood-gardens">Read our Longwood story →</a></div></article>`;
const tsaPrecheckCard = () => `<article class="travel-tip-card"><div class="tip-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg></div><div><span class="meta">Travel tips · Airport days</span><h3><a href="#/tsa-precheck">TSA PreCheck: Less Unpacking, More Sanity</a></h3><p>Four hours early, one plastic-bin standoff, and a much calmer wait in the lounge. Our take on TSA PreCheck, CLEAR+, and Global Entry.</p><a class="text-link" href="#/tsa-precheck">Read our airport tips →</a></div></article>`;
const falkirkCard = () => `<article class="feature falkirk-card"><img src="assets/falkirk/wheel.jpg" alt="The Falkirk Wheel above its basin, with a passenger boat below" width="1542" height="2048" loading="lazy" decoding="async"><div class="feature-copy"><span class="meta">Scotland · Our travel journal</span><h3><a href="#/falkirk-wheel">Our Falkirk Wheel Narrowboat Adventure</a></h3><p>Forty-seven feet of Holly, two beginners, and one unforgettable trip along the Union Canal. Come aboard for the Falkirk Wheel, stone bridges, and a shower mishap we still laugh about.</p><a class="text-link" href="#/falkirk-wheel">Read our Scotland story →</a></div></article>`;
const scotlandCard = () => `<article class="feature falkirk-card scotland-card"><img src="assets/falkirk/wheelboat.jpg" alt="A stone bridge reflected in the Union Canal, seen from Holly’s bow" width="2048" height="1542" loading="lazy" decoding="async"><div class="feature-copy"><span class="meta">Europe · United Kingdom</span><h3><a href="#/scotland">Scotland</a></h3><p>The Falkirk Wheel, quiet canals, and a little royal history in Linlithgow. Explore Scotland with us, one slow adventure at a time.</p><a class="text-link" href="#/scotland">Explore Scotland →</a></div></article>`;
const pages = {
    '/': () => `<section class="hero"><div class="hero-inner"><p class="eyebrow">ROBERT & BRENDA · TRAVEL THE BACK ROADS</p><h1>A little off the beaten path.<br>A lot to discover.</h1><p>Real places. Good stories. Unexpected detours.<br>Come along as we travel with a purpose—and keep our sense of humor handy.</p><a class="button" href="#/blog">COME ALONG FOR THE RIDE →</a></div><span class="hero-note">CURRENT CHAPTER: SARANDË, ALBANIA</span></section><div class="trail"><span>Take the scenic route</span><span>Meet the people</span><span>Bring your sense of humor</span></div><section class="section wrap"><div class="section-head"><div><p class="eyebrow">POSTCARDS FROM THE ROAD</p><h2>From our travel journal</h2></div><a href="#/blog" class="text-link">The travel journal →</a></div>${falkirkCard()}${storyCard()}</section><section class="purpose-band"><div class="wrap section split"><div><p class="eyebrow">MORE THAN A PLACE ON THE MAP</p><h2>Travel with a purpose.</h2><p>For us, the journey is about more than the view. It’s about faith, connection, and making room for the people and stories we meet along the way.</p><a class="text-link" href="#/purpose">The heart behind the journey →</a></div><div class="quote">“They knew where they were going.<br>We’re still learning!”<small>— BRENDA, ON OUR FIRST RIDE BACK TO SARANDË</small></div></div></section><section class="section wrap"><div class="section-head"><div><p class="eyebrow">WHERE THE ROAD HAS TAKEN US</p><h2>Start with Albania</h2></div><a class="text-link" href="#/destinations">Explore destinations →</a></div><a class="destination" href="#/albania"><img loading="lazy" decoding="async" src="assets/sarande.jpg" alt="Sarandë’s hillside buildings surrounding the clear waters of the bay" width="1210" height="911"><div class="overlay"><p>EUROPE / ALBANIAN RIVIERA</p><h3>Sarandë, Albania</h3><p>Sea views, new beginnings, and a guy who knows a guy. →</p></div></a></section><section class="hello"><p class="eyebrow">HELLO FROM THE BACK ROADS</p><h2>We’re Robert & Brenda.</h2><p>Travelers, storytellers, and believers that the best adventures often start with an unexpected turn. We’re glad you’re here.</p><a class="button outline" href="#/about">A LITTLE ABOUT US →</a></section>`,
    '/blog': () => intro('THE TRAVEL JOURNAL', 'Stories worth taking the long way for.', 'A little adventure, a little humor, and the honest details that never quite make it onto a postcard.') + `<section class="wrap section">${falkirkCard()}${tsaPrecheckCard()}${longwoodCard()}${epcotCard()}${storyCard()}</section>`,
    '/purpose': () => intro('THE HEART OF THE JOURNEY', 'Travel with a Purpose', 'Sometimes making a difference starts with a cup of coffee.') + purposeArticle,
    '/destinations': () => intro('PLACES & CHAPTERS', 'Where shall we go?', 'Explore our stories from Albania, Norway, and Scotland to EPCOT in Florida and Longwood Gardens in Pennsylvania, with family and memories along the way.') + `<section class="wrap section"><a class="destination" href="#/albania"><img src="assets/sarande.jpg" alt="A wide view across Sarandë’s bay toward the hillside buildings" width="1210" height="911" decoding="async"><div class="overlay"><p>EUROPE</p><h3>Albania</h3><p>Our current home base. Explore the story →</p></div></a>${norwayCard()}${scotlandCard()}<div class="destination-epcot">${epcotCard()}</div><div class="destination-longwood">${longwoodCard()}</div><div class="notice"><span class="meta">BACK HOME · UNITED STATES</span><h3>The road to goodbye</h3><p>Family visits in Idaho and Delaware, goodbyes to our siblings and parents, and a departure from Pennsylvania. The beginning of our Albania adventure is a story of home, too.</p><a class="text-link" href="#/ten-suitcases">Read how it all began →</a></div></section>`,
    '/falkirk-wheel': () => intro('THE TRAVEL JOURNAL / SCOTLAND', 'Our Falkirk Wheel Narrowboat Adventure: The Clampetts Visit Scotland', 'By Brenda Guida · Traveling with Rob') + falkirkArticle,
    '/scotland': () => intro('DESTINATIONS / SCOTLAND', 'Scotland, at our own pace.', 'A narrowboat named Holly, the Falkirk Wheel, and a journey along the Union Canal to Linlithgow.') + `<section class="wrap section">${falkirkCard()}<a class="text-link" href="#/destinations">← All destinations</a></section>`,
    '/tsa-precheck': () => intro('TRAVEL TIPS / AIRPORT DAYS', 'TSA PreCheck: Less Unpacking, More Sanity', 'Four hours early, one plastic-bin standoff, and a much calmer wait in the lounge.') + tsaPrecheckArticle,
    '/longwood-gardens': () => intro('THE TRAVEL JOURNAL / PENNSYLVANIA', 'Longwood Gardens: My Happy Place, in Every Season') + longwoodArticle,
    '/epcot': () => intro('THE TRAVEL JOURNAL / FLORIDA', 'EPCOT: Where Our Appetite for Travel May Have Begun') + epcotArticle,
    '/norway': () => intro('DESTINATIONS / NORWAY', 'Norway: Beautiful Views, Questionable Hiking Decisions, and One Missing Passport') + norwayArticle,
    '/albania': () => intro('DESTINATIONS / ALBANIA', 'Our Albanian chapter', 'We lived in Sarandë from February through May 2026. On September 11, we returned—with ten suitcases and a new beginning.') + `<section class="wrap section">${storyCard()}<div class="notice"><h3>Our home by the sea</h3><p>We’re settling into a sea-facing apartment in Building Zero Zero. After our temporary apartment at the back of the building, we can finally hear the waves.</p><a href="#/gallery" class="text-link">A glimpse of Sarandë →</a></div></section>`,
    '/gallery': () => intro('A GLIMPSE OF THE JOURNEY', 'The view from here.', 'Sarandë, Albania, through Brenda’s lens.') + `<section class="wrap section"><div class="sarande-gallery">${sarandePhotos.map((photo, i) => `<figure class="sarande-gallery-item"><button class="gallery-button" data-sarande-photo="${i}" aria-label="Enlarge photo: ${photo.caption}"><img class="gallery-img" src="${photo.src}" alt="${photo.alt}" width="1210" height="911" loading="lazy" decoding="async"></button><figcaption><h3>${photo.caption}</h3><p class="small">Sarandë, Albania · Photo by Brenda Guida</p></figcaption></figure>`).join('')}</div><p class="small sarande-gallery-note">Select a photo to take a closer look. <a class="text-link" href="#/credits">Photo credits →</a></p></section>`,
    '/about': () => intro('ABOUT US', 'We raised the boys. Now we take the back roads.') + `<div class="wrap"><article class="prose"><figure class="about-photo"><img src="assets/brenda-and-rob-waterfront.png" alt="Brenda and Rob smiling together by the waterfront at dusk" width="1447" height="1087" decoding="async" fetchpriority="high"><figcaption class="small">Brenda &amp; Rob</figcaption></figure><p>We’re a husband-and-wife team who believe the best adventures usually involve a back road, a good meal, and at least one wrong turn worth talking about later.</p><p>We’re a blended family: his, hers, and ours—all boys. We raised them in an old, six-bedroom Craftsman house with plexiglass windows. Yes, plexiglass. If you’ve raised boys, you probably don’t need an explanation.</p><p>These days, the boys are grown, most are married, and we’ve traded a house full of commotion for suitcases, sea views, and the occasional discussion about whether we missed our exit.</p><h2>It started with a birthday—and a one-way ticket.</h2><p>Our big travel chapter began with a trip to Norway to celebrate a milestone birthday for Brenda. After we returned home, a family emergency took us to Germany. We bought one-way tickets because we had no idea how long we would need to stay.</p><p>That trip had a very different purpose, but it reminded us how quickly life can change—and how much it matters to be there for the people you love.</p><p>We’d also watched people we knew work hard, retire, and pass away far too soon. Some never reached their mid-sixties or got to enjoy the trips they’d planned with their spouses. That stayed with us.</p><p>So we decided to make time for travel while we could still enjoy a long walk, climb the stairs, and get out of a rental car without turning it into a group project. We still collect a few aches and pains along the way, but we’d rather collect memories with them.</p><h2>More than 25 countries—and plenty of roads left to take.</h2><p>Since then, we’ve explored more than 25 countries and traveled throughout the USA. We love the famous sights, but we’re just as likely to remember a little village, a conversation with a stranger, or a meal so good we’re still discussing it three countries later.</p><p>That’s what <strong>Travel the Back Roads</strong> is about: finding the places, people, food, and stories that make a journey worth taking—and sharing what we learn along the way. Expect honest reviews, hidden gems, videos, and the occasional travel mishap. Those tend to become the best stories once everyone has had something to eat.</p><p>Our love of storytelling follows us home, too. We’re developing our children’s series, <em>The Adventures of Noel &amp; George</em>, as well as our <em>Travel the Back Roads Crime Mysteries</em> series, including <em>Death on the Falkirk Wheel</em>, set in Scotland. Apparently, visiting a place isn’t always enough. Sometimes we have to put a mystery in it.</p><p>For now, this is our travel journal: the goodbyes, the sea views, the memorable meals, and the moments that make us laugh.</p><p>Come wander with us. There’s plenty of road left—and we’ll probably stop for food.</p></article></div>`,
    '/contact': () => intro('LET’S KEEP IN TOUCH', 'Say hello from your corner of the world.', 'Have a travel story, a question, or a back road we should know about? We’d love to hear from you.') + `<section class="wrap section"><div class="contact-grid"><div class="contact-card"><span class="meta">CONVERSATIONS & UPDATES</span><h2>Find us on Facebook</h2><p>Follow our updates and reach out through our Facebook page.</p><a class="button" href="${fb}" target="_blank" rel="noopener">VISIT OUR FACEBOOK ↗</a></div><div class="contact-card"><span class="meta">A LITTLE MOTION, A LITTLE HUMOR</span><h2>Come along on YouTube</h2><p>Join us for travel clips and stories from the road.</p><a class="button outline" href="${yt}" target="_blank" rel="noopener">WATCH ON YOUTUBE ↗</a></div></div></section>`,
    '/credits': () => intro('THE DETAILS', 'Photo credits') + `<div class="wrap"><article class="prose"><h2>Sarandë, Albania</h2><p>The bay, waterfront, and harbor photographs featured across our Albania pages and gallery were taken by Brenda Guida and supplied for Travel the Back Roads.</p><h2>Scotland</h2><p>The photographs of the Falkirk Wheel, Holly, the Union Canal, and Linlithgow Palace were supplied by Brenda Guida from her personal collection.</p><h2>Our logo</h2><p>Travel the Back Roads logo supplied through our existing website.</p></article></div>`,
    '/ten-suitcases': () => intro('ALBANIA · OCTOBER 28, 2026', 'Ten suitcases and a new beginning', 'By Brenda & Rob · Our return to Sarandë') + `<div class="wrap"><article class="prose"><figure class="sarande-article-photo"><img src="assets/sarande-waterfront.jpg" alt="Sarandë’s waterfront and cafés beside the bay" width="1210" height="911" decoding="async"><figcaption class="small">Sarandë, Albania · Photo by Brenda Guida</figcaption></figure><p>Hello, family and friends!</p><p>We’ve been back in Sarandë, Albania, for about a month and a half now. We arrived on September 11, 2026, with ten suitcases, a whole lot of anticipation, and plenty of goodbyes still tugging at our hearts.</p><p>Before we tell you about life by the sea, we should probably tell you how we got here!</p><h2>How do you pack up a life?</h2><p>Apparently, one yard sale at a time.</p><p>We rented out our house and sold just about everything we owned. What remains back home fits into a 5-by-5-by-8-foot storage unit: treasures from our children, their artwork and school projects, and our favorite Christmas tree ornaments. The things we simply couldn’t part with.</p><p>My Le Creuset pots and pans and Fiesta dinnerware went to my daughter-in-law. I’m happy they stayed in the family, but yes, there may have been tears. Those pots deserved a proper goodbye, too!</p><p>A huge thank-you goes to our neighbor Ellen, who helped us sell our belongings and kept me focused. Naturally, I wanted top dollar for everything. Ellen finally asked, “Do you want to get rid of it, or do you want to make money?”</p><p>Right. We were trying to get rid of it. Apparently, I had been running an estate sale at museum prices.</p><p>We put our larger items on Facebook Marketplace, which worked out well once we explained to buyers that we were moving to Albania. Little by little, the house emptied, and this adventure began to feel very real.</p><h2>The hardest goodbyes</h2><p>Before leaving, we made the rounds to spend time with family.</p><p>We drove to Idaho to visit our son, daughter-in-law, and grandchild, and to Delaware to see our other son, daughter-in-law, and two grandchildren. There were big hugs, lots of kisses, and the kind of goodbyes you wish you could stretch just a little longer.</p><p>We also said goodbye to our siblings and our parents in Iowa, New Jersey, Pennsylvania, and Maryland.</p><p>Selling furniture is one thing. Saying goodbye to the people you love is something else entirely.</p><h2>Ten suitcases and a one-way adventure</h2><p>Our original plan was to return to Albania on October 1, when our apartment rental began. But we’d rented out our house, sold just about everything, and spent a week sleeping on an air mattress.</p><p>We couldn’t take it any longer. Apparently, our sense of adventure does not extend to getting up off the floor every morning.</p><p>So we moved our departure up to September 10. Albania was calling—and so was a real bed.</p><p>We hired a driver to take us from Pottstown, Pennsylvania, to Newark Airport. From there, we flew to London, then on to Tirana, Albania, then drove about four hours south to Sarandë.</p><p>And yes, we brought ten suitcases.</p><p>ChatGPT said bringing our clothing would be cheaper than replacing it. So there we were, putting that advice to the test—and needing a very large vehicle on the other end.</p><p>Fortunately, having already lived in Sarandë from February through May earlier this year, we knew a guy.</p><p>Our guy was Danny.</p><p>Danny wasn’t picking us up himself, but Danny knew a guy. And that guy met us at the airport with a van that could seat about twenty people.</p><p>There was plenty of room for our suitcases—and, as it turned out, a small business opportunity.</p><h2>“Do you want to make some money?”</h2><p>With all those empty seats, our new guy asked whether we wanted to make some money by picking up passengers along the way to Sarandë.</p><p>If this had been our first rodeo, we might have been a little nervous. But we’d been here before. Sure! Apparently, we were in the transportation business now.</p><p>People waited along the roadside, climbed aboard, and let the driver know when they wanted to get off. Sometimes we couldn’t see a house or village anywhere. Someone would simply step out in what looked to us like the middle of nowhere.</p><p>They knew where they were going. We’re still learning!</p><p>We made 1,000 lek from the passengers we picked up along the way. We might have made more, but our guy missed a few potential customers because he was busy smoking and talking on the phone. Passenger recruitment was clearly something he fit in between his other activities.</p><p>Unfortunately, my black linen Talbots blazer stayed on the bus when we got off.</p><p>We texted “the guy” a few times, but he never responded.</p><p>Maybe he isn’t our guy after all.</p><p>So, our first Albanian business venture earned us 1,000 lek—about $10—and cost me an expensive, not-on-sale Talbots blazer. I’m still working out the accounting.</p><h2>Back to Building Zero Zero</h2><p>After the long journey, we arrived at Building Zero Zero, the same apartment building where we stayed from February through May. Several other Americans live here, too, and the building sits right on the sea.</p><p>During our earlier stay, our apartment was on the side of the building. This time, we had rented one at the front, overlooking the water, beginning October 1.</p><p>Arriving early meant we needed somewhere to stay from September 11 until then. Thank God, an apartment was available in the same building for those exact dates!</p><p>That temporary apartment was at the back, facing another building, with a side view of the sea. We could catch a glimpse of the water, but we couldn’t hear the waves crashing onto the shore.</p><p>Now we’re in our sea-facing apartment, and we can hear them.</p><p>After all the sorting, selling, packing, traveling, and goodbyes, hearing the sea from our home feels especially sweet.</p><h2>Finding our rhythm again</h2><p>We’ve also started attending our church, Kisha Jeta Triumfale, again. Returning to a familiar church has helped us settle back into life here.</p><p>We also want to share more about how Rob and I came to this point—and why we wanted to travel with purpose. That story deserves its own space.</p><p>For now, picture us here in Sarandë: unpacked, settling in, listening to the waves, and missing the people we love.</p><p>And if you happen to see a guy in a lovely woman’s black Talbots blazer driving a twenty-passenger van, please tell him we’ve been trying to reach him.</p><p>With love from Albania,</p><p>Rob and me</p><a class="text-link" href="#/blog">← Back to the journal</a></article></div>`
};
const titles = {
    '/': 'Home',
    '/blog': 'Blog',
    '/falkirk-wheel': 'Our Falkirk Wheel Narrowboat Adventure: The Clampetts Visit Scotland',
    '/scotland': 'Scotland: Falkirk, the Union Canal, and Linlithgow',
    '/tsa-precheck': 'TSA PreCheck: Less Unpacking, More Sanity',
    '/purpose': 'Travel with a Purpose',
    '/destinations': 'Destinations',
    '/albania': 'Albania',
    '/longwood-gardens': 'Longwood Gardens: My Happy Place, in Every Season',
    '/epcot': 'EPCOT: Where Our Appetite for Travel May Have Begun',
    '/norway': 'Norway: fjords, Oslo, Bergen, and Nigardsbreen',
    '/gallery': 'Gallery',
    '/about': 'About',
    '/contact': 'Contact',
    '/credits': 'Photo credits',
    '/ten-suitcases': 'Ten suitcases and a new beginning'
};

function render() {
    let route = location.hash.slice(1) || '/';
    main.innerHTML = Object.prototype.hasOwnProperty.call(pages, route) ? pages[route]() : intro('A SMALL DETOUR', 'This road doesn’t lead anywhere yet.') + '<div class="wrap section"><a class="button" href="#/">BACK HOME →</a></div>';
    if (storyRoutes.includes(route)) main.insertAdjacentHTML('beforeend', brendaCard());
    document.title = (Object.prototype.hasOwnProperty.call(titles, route) ? titles[route] : 'Page not found') + ' | Travel the Back Roads';
    document.querySelectorAll('nav a').forEach(a => {
        let r = a.hash.slice(1);
        const active = r === route || (r === '/blog' && ['/ten-suitcases', '/epcot', '/longwood-gardens', '/tsa-precheck', '/falkirk-wheel'].includes(route)) || (r === '/destinations' && ['/albania', '/norway', '/scotland'].includes(route));
        if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current')
    });
    document.querySelector('nav').classList.remove('open');
    document.getElementById('menu').setAttribute('aria-expanded', 'false');
    document.querySelectorAll('[data-sarande-photo]').forEach(button => button.addEventListener('click', () => {
        const photo = sarandePhotos[Number(button.dataset.sarandePhoto)];
        const box = document.getElementById('lightbox');
        const image = box.querySelector('img');
        image.src = photo.src;
        image.alt = photo.alt;
        document.getElementById('lightbox-caption').textContent = photo.caption + ' · Sarandë, Albania · Photo by Brenda Guida.';
        box.showModal()
    }));
    window.scrollTo(0, 0);
    countVisit(route)
}

// Visit counter: one same-origin 1x1 image per render. The slug comes only from a route that exists in pages
// (never the raw hash or search text). No query string, cookie, storage, or ID.
function countVisit(route) {
    const slug = Object.prototype.hasOwnProperty.call(pages, route) ? (route.slice(1) || 'home') : 'not-found';
    new Image().src = '/v/' + slug + '.gif'
}

window.addEventListener('hashchange', () => {
    render();
    main.focus({preventScroll: true})
});
render();
document.getElementById('menu').addEventListener('click', e => {
    const open = document.querySelector('nav').classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', String(open));
    e.currentTarget.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation')
});
const search = document.getElementById('search'), query = document.getElementById('query'),
    results = document.getElementById('results');
const index = Object.entries(titles).filter(([r]) => r != '/credits').map(([route, title]) => ({
    route,
    title,
    text: pages[route]().replace(/<[^>]*>/g, ' ').toLowerCase()
}));

function searchNow() {
    const q = query.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const matches = index.filter(item => !q || (item.title + ' ' + item.text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q));
    results.replaceChildren();
    if (!matches.length) {
        results.textContent = 'No matches yet. Try Albania, family, or purpose.';
        return
    }
    matches.forEach(item => {
        const a = document.createElement('a');
        a.href = '#' + item.route;
        a.textContent = item.title + ' →';
        a.addEventListener('click', () => search.close());
        results.appendChild(a)
    })
}

document.querySelector('.search-toggle').addEventListener('click', () => {
    search.showModal();
    searchNow();
    query.focus()
});
query.addEventListener('input', searchNow);

// "Get in touch" pop-up with Brenda's number. Esc and the close button close it; focus goes back to the trigger.
const callBrenda = document.getElementById('call-brenda');
const getInTouch = document.querySelector('.get-in-touch');
getInTouch.addEventListener('click', () => callBrenda.showModal());
callBrenda.addEventListener('close', () => getInTouch.focus());

// Close the photo lightbox when its credits link is followed (was an inline onclick, which the CSP blocks).
document.querySelector('.lightbox-credits').addEventListener('click', () => document.getElementById('lightbox').close());
document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        search.showModal();
        searchNow();
        query.focus()
    }
});

// Casual-saving deterrents only. Publicly displayed photos cannot be copy-proof.
function isPersonalPhoto(target) {
    return target instanceof HTMLImageElement && target.getAttribute('src')?.startsWith('assets/norway/')
}

document.addEventListener('contextmenu', e => {
    if (isPersonalPhoto(e.target)) e.preventDefault()
});
document.addEventListener('dragstart', e => {
    if (isPersonalPhoto(e.target)) e.preventDefault()
});
