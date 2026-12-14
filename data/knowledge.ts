// FusionBot's style notes, written for this app. The bot finds the note closest to a question
// (services/chat.ts) and answers from it, so its advice is limited to what is written here.

export interface Note { q: string; a: string }

export const NOTES: Note[] = [
  // Colour
  { q: 'Does navy go with black?', a: 'Yes, if the contrast is clear. Pair a true navy with a true black and add a lighter third colour like white, grey or camel so it looks intentional, not like you dressed in the dark.' },
  { q: 'Can I wear brown and black together?', a: 'Absolutely. Keep them clearly different (dark chocolate with jet black looks muddy) and repeat one of them somewhere, like brown shoes with a brown belt and a black knit.' },
  { q: 'What colours go with olive green?', a: 'Olive loves white, cream, beige, navy, black, rust and mustard. For a bolder look try olive with burgundy. Skip bright greens next to it; they fight.' },
  { q: 'What colours go with beige or camel?', a: 'Beige and camel work with white, black, navy, brown, olive and soft blues. Tone-on-tone beige looks expensive if you mix textures, like a knit with smooth trousers.' },
  { q: 'What colour goes with maroon or burgundy?', a: 'Maroon pairs well with navy, grey, beige, cream, olive and mustard. Gold jewellery makes it richer; for Indian festive wear it is gorgeous with gold zari.' },
  { q: 'What colour shirt goes with grey trousers?', a: 'Grey trousers are easy: white, light blue, navy, pink, lavender and black all work. Brown or black shoes both suit grey; match your belt to the shoes.' },
  { q: 'What goes with a white shirt?', a: 'Everything, which is why it is the best shirt you own. Navy, black, grey, beige or blue denim bottoms all work; roll the sleeves for casual, tuck it in for office.' },
  { q: 'What colours go with mustard yellow?', a: 'Mustard looks great with navy, denim blue, grey, white, olive, brown and burgundy. Keep everything else muted so the mustard is the hero.' },
  { q: 'How do I wear pastel colours?', a: 'Pair one or two pastels with white, cream, light grey or denim. Head-to-toe pastels work too if the shades are equally soft. Avoid pairing pastels with harsh black unless you want contrast.' },
  { q: 'Can I wear all black?', a: 'All black is always chic. Mix textures (cotton, leather, knit) and fits so it does not look flat, and add one metallic accessory or a white sneaker to break it up.' },
  { q: 'How many colours should an outfit have?', a: 'A safe rule: one or two main colours plus neutrals. Black, white, grey, beige, navy, brown and olive count as neutrals. Three loud colours at once is a deliberate maximalist choice, not an accident.' },
  { q: 'What colours suit dark or brown skin?', a: 'Rich jewel tones (emerald, cobalt, ruby, mustard), crisp white and warm earth tones look stunning on deeper skin. Really, wear what you love; contrast and fit matter more than any chart.' },
  { q: 'What colours suit fair skin?', a: 'Navy, soft pastels, emerald, berry tones and charcoal usually flatter fair skin. Very pale beige right next to the face can wash you out, so add a colour near the face.' },
  { q: 'Is denim on denim okay?', a: 'Yes. The easiest version is two clearly different washes, like a light denim shirt with dark jeans. Same-wash double denim is bolder; keep everything else simple.' },
  { q: 'How do I mix prints and patterns?', a: 'Vary the scale (a big floral with a small stripe), keep one shared colour across both, and let one print lead. When in doubt, pair a print with a plain piece.' },
  // Occasions
  { q: 'What should I wear to an Indian wedding as a guest?', a: 'Go festive but do not outshine the couple. Women: a lehenga, anarkali or silk saree in rich colours. Men: a kurta with churidar, a Nehru jacket set or a bandhgala. Avoid all white and all black at Hindu weddings.' },
  { q: 'What to wear to a day wedding or haldi in summer?', a: 'Breathable cotton, linen or chanderi in yellows, pastels and brights. Women: a light lehenga, sharara or cotton-silk saree. Men: a light kurta with churidar or a linen bandhgala. Flats or juttis beat heels on grass.' },
  { q: 'What should I wear to a mehendi or sangeet?', a: 'Mehendi is colourful and relaxed: greens, yellows and florals in easy fabrics, with sleeves you can push up. Sangeet is party mode: shimmer, a flared lehenga or a sharp Indo-western look you can dance in.' },
  { q: 'What should I wear for Diwali?', a: 'Diwali calls for festive ethnic wear: silk kurtas, sarees, lehengas or Indo-western sets in jewel tones and gold. Keep dupattas and flowy sleeves away from diyas and crackers.' },
  { q: 'What should I wear to a job interview?', a: 'Dress one step above the company\'s daily dress code. A well-fitted shirt or blouse, tailored trousers or a knee-length skirt, clean closed shoes, and a blazer for formal offices. Neutral colours, nothing distracting.' },
  { q: 'What is business casual?', a: 'Business casual means collared shirts or neat blouses, chinos or tailored trousers, optional blazer, loafers or neat flats. No ripped jeans, gym wear, flip flops or loud graphics.' },
  { q: 'What should I wear on a first date?', a: 'Wear something that feels like you on a good day. Dark jeans or a midi skirt, a top or shirt that fits well, clean shoes and one interesting detail. Comfort shows as confidence.' },
  { q: 'What to wear to a party or club?', a: 'Pick one statement: a shimmer top, a slip dress, a bold shirt or a leather jacket. Keep the rest sleek, and wear shoes you can actually stand in for hours.' },
  { q: 'What should I wear to the beach or Goa?', a: 'Linen shirts, cotton shorts, breezy dresses and kaftans, sandals or slides, sunglasses and a hat. Light colours keep you cool; skip heavy denim and closed shoes.' },
  { q: 'What to wear in the monsoon or rain?', a: 'Quick-dry fabrics, darker colours that hide splashes, cropped or rolled trousers, waterproof sandals or rubber shoes, and a light rain jacket. Leave suede, silk and white canvas sneakers at home.' },
  { q: 'What should I wear in winter, like in Delhi?', a: 'Layer: a thermal or tee, a shirt or knit, then a jacket or coat. Dark jeans or wool trousers, boots or closed sneakers, and a scarf. Layers let you adjust between cold mornings and sunny afternoons.' },
  { q: 'What should I wear to college?', a: 'Comfortable and repeatable: jeans or joggers, tees, shirts and a hoodie, sneakers and a backpack. Add one item you love so it still feels like your style.' },
  { q: 'What should I wear to the gym?', a: 'Moisture-wicking tees or tanks, shorts, joggers or leggings, and proper training shoes for your activity. Cotton soaks up sweat; save it for after.' },
  { q: 'What to wear for travel or a flight?', a: 'Soft layers: joggers or stretchy trousers, a tee, a hoodie or cardigan, and slip-on sneakers. Wear your bulkiest shoes and jacket on the plane to save bag space.' },
  // Fit and body
  { q: 'How should trousers fit?', a: 'Trousers should sit at your waist without a belt doing all the work, fall straight from the hip, and break lightly on the shoe (or not at all for a modern look). Too long bunches; too tight pulls at the pockets.' },
  { q: 'How should a shirt fit?', a: 'The shoulder seam should sit on your shoulder bone, buttons should not pull, and the sleeve should end at the wrist. Untucked shirts should end around mid-fly.' },
  { q: 'How do I look taller?', a: 'Dress in one colour or close shades top to bottom, choose high-waisted bottoms, vertical lines and V-necks, and keep trousers the right length. Shoes in the same tone as your trousers lengthen the leg.' },
  { q: 'How do I look slimmer?', a: 'Fit matters most: clothes that skim rather than cling or hang. Darker colours, vertical seams, structured fabrics and a defined waist all help. Oversized everything adds bulk.' },
  { q: 'What suits a pear body shape?', a: 'For a pear shape, balance wider hips with detail up top: bright or patterned tops, boat necks, structured shoulders, and darker A-line or straight bottoms.' },
  { q: 'What suits an apple body shape?', a: 'For an apple shape, choose longer tops, empire waists, V-necks and straight or wrap dresses that skim the middle. Straight-leg trousers balance the silhouette.' },
  { q: 'What suits an hourglass body shape?', a: 'For an hourglass shape, show your waist: wrap dresses, belts, fitted tops and high-waisted bottoms. Shapeless boxy pieces hide your proportions.' },
  { q: 'What suits a rectangle body shape?', a: 'For a rectangle shape, create curves with belts, peplums, layers and ruffles, or lean into the straight line with sharp tailoring and long jackets.' },
  { q: 'What suits an inverted triangle body shape?', a: 'For an inverted triangle, keep tops simple and darker, with V-necks, and add volume or colour below: wide-leg trousers, A-line skirts, bright bottoms.' },
  // Wardrobe basics
  { q: 'What are wardrobe essentials or a capsule wardrobe?', a: 'Start with: white and black tees, a white shirt, dark jeans, neutral trousers, a knit, a jacket, white sneakers and one smart pair of shoes. Add a kurta and one festive outfit for Indian occasions.' },
  { q: 'How do I build a wardrobe on a budget?', a: 'Buy versatile neutrals first, then add colour. Check how many outfits a new piece makes with what you own (aim for three or more), shop end-of-season sales, and tailor cheap pieces to fit.' },
  { q: 'How do I take care of jeans?', a: 'Wash jeans inside out in cold water, and not after every wear. Air dry them; the dryer fades and shrinks denim.' },
  { q: 'How do I store a silk saree?', a: 'Wrap silk sarees in soft cotton or muslin, not plastic. Refold them every few months along new lines so the folds do not tear, and keep them away from direct sun.' },
  { q: 'How do I keep white sneakers clean?', a: 'Wipe them after wearing, scrub with mild soap and an old toothbrush, and use a magic eraser on the soles. Stuff with paper and air dry away from direct heat.' },
  // Accessories and shoes
  { q: 'Should my belt match my shoes?', a: 'For formal outfits, yes: match the colour and roughly the finish. For casual looks it matters less, but keeping them in the same family still looks tidy.' },
  { q: 'Can I wear sneakers with a suit or formal outfit?', a: 'Clean, minimal leather sneakers with a slim suit is a modern smart-casual move. Keep them spotless and skip it for interviews, black tie and conservative offices.' },
  { q: 'Is it okay to wear socks with sandals?', a: 'It is a deliberate gorpcore look if the socks are plain and chunky and the sandals are sporty. With thin dress socks and formal sandals it reads as a mistake. Know which one you are doing.' },
  { q: 'Which sunglasses suit my face shape?', a: 'Contrast your face: round faces suit angular frames, square faces suit round or oval frames, oval faces suit almost anything, and heart-shaped faces suit lighter bottom-heavy frames.' },
  { q: 'How do I choose a watch?', a: 'A simple watch with a leather or metal strap works with almost everything. Match leather straps to your shoes for formal wear; save chunky sports watches for casual outfits.' },
  { q: 'How do I accessorise an outfit?', a: 'Pick one focal point: statement earrings or a bold necklace, not both. Match metals, and let simple outfits carry bigger accessories.' },
  // Roasts and rules
  { q: 'Roast my outfit', a: 'Describe it and I will be honest. Quick tip in the meantime: if three things in your outfit are fighting for attention, take one off.' },
  { q: 'Can I wear white after a certain season, or other old fashion rules?', a: 'Old rules like no white after summer are dead. Wear white whenever you like; just choose heavier fabrics like wool or denim in colder months.' },
  { q: 'Is it okay to repeat outfits?', a: 'Totally. Repeating outfits is how style signatures are made. Change one piece or accessory and it reads as a new look.' },
];
