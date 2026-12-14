// Style DNA quiz bank, written for this app. Each question has one answer per archetype; the quiz shows
// 5 random questions with 4 random answers each (services/styleEngine.ts), so retakes feel different.
import type { Archetype } from './archetypes';

export const QUIZ_BANK: { question: string; answers: Record<Archetype, string> }[] = [
  {
    question: 'Which city is your ideal weekend getaway?',
    answers: {
      minimalist: 'Copenhagen: design shops and quiet cafés', bohemian: 'Goa: beach shacks and flea markets',
      streetwear: 'Tokyo: sneaker stores and neon nights', classic: 'Paris: museums and long lunches',
      eclectic: 'Mexico City: murals, markets and colour everywhere', glam: 'Dubai: rooftop dinners and five-star everything',
      vintage: 'Pondicherry: old French streets and bookshops',
    },
  },
  {
    question: "What's your go-to coffee order?",
    answers: {
      minimalist: 'A black Americano', bohemian: 'Oat-milk chai with honey', streetwear: 'Iced cold brew, extra large',
      classic: 'A proper cappuccino', eclectic: 'Whatever the seasonal special is', glam: 'A rose latte, for the photo',
      vintage: 'Filter coffee in a steel tumbler',
    },
  },
  {
    question: 'Pick a Friday night plan.',
    answers: {
      minimalist: 'A new restaurant with one or two close friends', bohemian: 'An open-air gig or a bonfire',
      streetwear: 'A sneaker launch, then street food', classic: 'Dinner reservations and a good wine list',
      eclectic: 'An art opening that turns into karaoke', glam: 'Cocktails and dancing until late',
      vintage: 'A record shop, then an old movie',
    },
  },
  {
    question: 'Your dream living room has...',
    answers: {
      minimalist: 'White walls, one great chair and nothing extra', bohemian: 'Plants, rugs and floor cushions everywhere',
      streetwear: 'A big screen, a gaming setup and posters', classic: 'A leather sofa and a wall of books',
      eclectic: 'Every colour, every print, somehow it works', glam: 'Velvet, mirrors and a chandelier',
      vintage: 'A record player and furniture from your grandparents',
    },
  },
  {
    question: 'Which playlist is on repeat?',
    answers: {
      minimalist: 'Lo-fi and ambient', bohemian: 'Indie folk and acoustic', streetwear: 'Hip-hop and drill',
      classic: 'Jazz standards', eclectic: 'A bit of everything, shuffled', glam: 'Pop divas and dance hits',
      vintage: 'Old Bollywood and 70s rock',
    },
  },
  {
    question: 'How do you pack for a trip?',
    answers: {
      minimalist: 'One small bag, everything mix-and-match', bohemian: 'Flowy pieces that roll up small',
      streetwear: 'Three pairs of sneakers, minimum', classic: 'A plan for every day, folded neatly',
      eclectic: 'Too much, and all of it bright', glam: 'Outfits first, the rest if there is room',
      vintage: 'That one jacket I wear everywhere',
    },
  },
  {
    question: 'Pick a movie to watch tonight.',
    answers: {
      minimalist: 'A slow, beautiful indie film', bohemian: 'A road-trip story', streetwear: 'A heist thriller',
      classic: 'A black-and-white classic', eclectic: 'An animated film with wild visuals', glam: 'A red-carpet musical',
      vintage: 'A 90s rom-com',
    },
  },
  {
    question: 'Your ideal Sunday morning is...',
    answers: {
      minimalist: 'Yoga, then a clean, quiet brunch', bohemian: 'A farmers market with a tote bag',
      streetwear: 'A pickup game, then a big breakfast', classic: 'The newspaper and a long walk',
      eclectic: 'A craft workshop or a thrift haul', glam: 'A spa appointment', vintage: 'Pancakes and old vinyl',
    },
  },
  {
    question: 'Which word would friends use for you?',
    answers: {
      minimalist: 'Calm', bohemian: 'Free-spirited', streetwear: 'Cool', classic: 'Reliable',
      eclectic: 'Unpredictable', glam: 'Fabulous', vintage: 'Sentimental',
    },
  },
  {
    question: 'Choose a dessert.',
    answers: {
      minimalist: 'Dark chocolate, one square', bohemian: 'Fresh mango with chilli', streetwear: 'A loaded milkshake',
      classic: 'Crème brûlée', eclectic: 'Rainbow gelato, three flavours', glam: 'Champagne macarons',
      vintage: "Grandma's gulab jamun",
    },
  },
];
