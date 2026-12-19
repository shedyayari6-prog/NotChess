-- The Sacreficer is now called the Dark Rook. Its id ('sacreficer') stays, so armies, collections and skins keep working.
update public.pieces
set name = 'Dark Rook', description = 'A dark rook that raises a protective stone wall when the King castles with it.'
where id = 'sacreficer';
