export type TemplateCategory = "Saree" | "Jewellery" | "Bridal" | "Catalogue";

export type FashionTemplate = {
  id: string;
  title: string;
  category: TemplateCategory;
  image: string;
  badge: string;
  description: string;
  aspect: "square" | "portrait";
  prompt: string;
};

export const fashionTemplates: FashionTemplate[] = [
  {
    id: "temple-story-collage",
    title: "Temple Story Collage",
    category: "Saree",
    image: "/templates/temple-collage.jpg",
    badge: "4 scenes",
    description: "One hero portrait with three supporting poses in warm temple light.",
    aspect: "portrait",
    prompt:
      "Create a clean vertical editorial collage with one dominant standing portrait, one large soft close-up behind it, and two smaller seated or candid portraits. Use warm South Indian temple architecture, oil-lamp highlights and coherent golden lighting across every panel. Remove all social-media interface elements.",
  },
  {
    id: "royal-bridal-montage",
    title: "Royal Bridal Montage",
    category: "Bridal",
    image: "/templates/royal-bridal.jpg",
    badge: "Bridal hero",
    description: "Layered bridal portraits with jewellery-forward royal styling.",
    aspect: "portrait",
    prompt:
      "Create a premium vertical bridal montage with a central waist-up hero, a large softly blended facial close-up, one elegant full or three-quarter pose, and one calm seated detail pose. Use rich palace interiors, cinematic golden light and polished luxury-campaign colour grading.",
  },
  {
    id: "heritage-postcards",
    title: "Heritage Postcards",
    category: "Catalogue",
    image: "/templates/heritage-portrait.jpg",
    badge: "Editorial",
    description: "Main portrait with three tactile paper-frame inset photographs.",
    aspect: "portrait",
    prompt:
      "Create an editorial heritage portrait with one large seated hero image and three smaller paper-photo inset frames along one side. Use carved wood, jasmine accents, soft window light and refined magazine composition. Do not add handwriting, logos, captions or watermarks.",
  },
  {
    id: "jewellery-detail-grid",
    title: "Jewellery Detail Grid",
    category: "Jewellery",
    image: "/templates/jewellery-grid.jpg",
    badge: "4 close-ups",
    description: "Face, necklace, earrings and bangles shown in a clean 2 x 2 grid.",
    aspect: "square",
    prompt:
      "Create a clean square 2-by-2 luxury detail grid. Include a graceful face-and-necklace portrait, an artistic bangles close-up near the face, a saree-border and wrist detail, and an ear-chain or earring side profile. Keep product geometry and placement legible in every crop.",
  },
  {
    id: "golden-bridal-portraits",
    title: "Golden Bridal Portraits",
    category: "Bridal",
    image: "/templates/golden-bridal.jpg",
    badge: "3 portraits",
    description: "Three expressive portraits for a rich wedding campaign.",
    aspect: "portrait",
    prompt:
      "Create a seamless vertical three-portrait bridal composition: a large softly lit close-up, a confident three-quarter standing hero, and a graceful seated portrait. Use warm ceremonial lamps, floral hair styling and rich but natural gold tones.",
  },
  {
    id: "silk-window-editorial",
    title: "Silk Window Editorial",
    category: "Saree",
    image: "/templates/silk-window-editorial.jpg",
    badge: "Natural portrait",
    description: "A quiet seated silk portrait shaped by carved-window daylight.",
    aspect: "portrait",
    prompt:
      "Create one premium vertical seated silk-saree portrait beside a carved teak window. Use soft side daylight, calm heritage styling and a complete readable drape. Keep the pallu over the shoulder and body fabric on the torso, hip and pleats.",
  },
  {
    id: "courtyard-pallu-walk",
    title: "Courtyard Pallu Walk",
    category: "Saree",
    image: "/templates/pallu-walk.jpg",
    badge: "Movement",
    description: "A full-length walking portrait with a shoulder-led flowing pallu.",
    aspect: "portrait",
    prompt:
      "Create one full-length vertical walking portrait in a bright heritage courtyard. Show graceful movement and a pallu flowing only from behind the shoulder, while the body fabric remains on the torso, hip and front pleats. Keep fabric details crisp and natural.",
  },
  {
    id: "necklace-campaign",
    title: "Necklace Campaign",
    category: "Jewellery",
    image: "/templates/jewellery-closeup.jpg",
    badge: "Neck focus",
    description: "A jewellery-first hero with supporting macro details.",
    aspect: "portrait",
    prompt:
      "Create a vertical jewellery campaign led by a chest-up hero portrait, with two supporting close-ups for necklace construction and earrings. Use controlled golden studio light and a restrained heritage background. The jewellery must remain fully visible and unobstructed.",
  },
  {
    id: "single-catalogue-hero",
    title: "Single Catalogue Hero",
    category: "Catalogue",
    image: "/templates/studio-catalogue.jpg",
    badge: "Single image",
    description: "One polished portrait without collage panels or text.",
    aspect: "portrait",
    prompt:
      "Create one clean premium vertical catalogue photograph, not a collage. Use a graceful three-quarter standing pose, refined South Indian heritage interior, warm directional light and enough framing to read the saree drape and jewellery clearly. No text or interface overlays.",
  },
  {
    id: "lamp-bridal-story",
    title: "Lamp Bridal Story",
    category: "Bridal",
    image: "/templates/lamp-bridal.jpg",
    badge: "3 portraits",
    description: "A rich ruby bridal montage with lamps and jasmine details.",
    aspect: "portrait",
    prompt:
      "Create a seamless vertical bridal montage with one dominant three-quarter portrait and two smaller supporting poses. Use jasmine, brass lamps and warm ceremonial light. Keep the product mapping identical across all portraits.",
  },
  {
    id: "bangles-and-earrings",
    title: "Bangles & Earrings",
    category: "Jewellery",
    image: "/templates/bangle-story.jpg",
    badge: "Detail set",
    description: "Intimate hand, wrist and side-profile jewellery photography.",
    aspect: "square",
    prompt:
      "Create a square luxury jewellery story with four intimate crops: bangles on wrist, earrings in side profile, hands resting on saree border, and a smiling portrait. Keep each uploaded item on its anatomically correct location and preserve exact design geometry.",
  },
  {
    id: "palace-postcard-editorial",
    title: "Palace Postcard Editorial",
    category: "Catalogue",
    image: "/templates/palace-editorial.jpg",
    badge: "Editorial insets",
    description: "A pale-stone palace hero with two distinct postcard portraits.",
    aspect: "portrait",
    prompt:
      "Create a premium vertical palace editorial with one large seated hero and two smaller paper-border inset photographs showing different poses. Use pale stone architecture, cool natural daylight and restrained luxury styling. Do not add text or handwriting.",
  },
];

export const templateCategories = [
  "All",
  "Saree",
  "Jewellery",
  "Bridal",
  "Catalogue",
] as const;
