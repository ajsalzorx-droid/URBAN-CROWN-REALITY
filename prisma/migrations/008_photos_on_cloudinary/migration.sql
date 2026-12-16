-- The site's own photos (home page) get a place in the database, next to the property photos.
CREATE TABLE site_photos (
  name text PRIMARY KEY,
  url  text NOT NULL CHECK (url LIKE 'https://%')
);
INSERT INTO site_photos (name, url) VALUES
  ('hero',          'https://res.cloudinary.com/pcztl9bf/image/upload/roomly/site/hero.webp'),
  ('deira',         'https://res.cloudinary.com/pcztl9bf/image/upload/roomly/site/hero.webp'),
  ('business-bay',  'https://res.cloudinary.com/pcztl9bf/image/upload/roomly/site/area-business-bay.webp'),
  ('marina',        'https://res.cloudinary.com/pcztl9bf/image/upload/roomly/site/area-marina.webp'),
  ('list-property', 'https://res.cloudinary.com/pcztl9bf/image/upload/roomly/samples/photo-1600210492486-724fe5c67fb0.webp');

-- The photos of the sample listings were copied from Unsplash to Cloudinary under the same names.
UPDATE listings
SET image_url = replace(image_url, 'https://images.unsplash.com/', 'https://res.cloudinary.com/pcztl9bf/image/upload/roomly/samples/') || '.webp'
WHERE image_url ~ '^https://images\.unsplash\.com/photo-(1600607687939-ce8a6c25118c|1600210491369-e753d80a41f3|1600566753086-00f18fb6b3ea|1600607687644-c7171b42498f|1600566753190-17f0baa2a6c3|1600566752355-35792bedcfea|1600607687920-4e2a09cf159d|1600210492486-724fe5c67fb0)$';
