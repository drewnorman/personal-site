const url = import.meta.env.PUBLIC_SITE_URL ?? 'https://adre.me';
const imagePath = '/images/drew-portrait-2026-12.jpg';

export default {
  name: 'Drew Norman | Full Stack Developer',
  url,
  imagePath,
  image: `${url}${imagePath}`,
  fontUrls: {
    base: 'https://fonts.googleapis.com/css2?family=Heebo:wght@300&family=Staatliches&family=Rubik:wght@300&display=swap',
  },
};
