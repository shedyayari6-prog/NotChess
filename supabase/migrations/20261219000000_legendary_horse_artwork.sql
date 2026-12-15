update public.pieces
set artwork_url = case id
  when 'shadowHorse' then '/assets/pieces/special/mvp/Shadow Horse.png'
  when 'iceHorse' then '/assets/pieces/special/mvp/Ice Horse.png'
end
where id in ('shadowHorse', 'iceHorse');
