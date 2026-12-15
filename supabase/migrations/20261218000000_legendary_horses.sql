insert into public.pieces
  (id, name, description, deployment_class, rarity, movement_type, ability_type, artwork_url, is_special)
values
  ('shadowHorse', 'Shadow Horse', 'An umbral knight that slips into the shadows when captured.', 'knight', 'legendary',
   'Knight', 'triggered', '/assets/pieces/special/mvp/Shadow Horse.png', true),
  ('iceHorse', 'Ice Horse', 'A frostborn knight that freezes the path it leaps across.', 'knight', 'legendary',
   'Knight', 'triggered', '/assets/pieces/special/mvp/Ice Horse.png', true);
