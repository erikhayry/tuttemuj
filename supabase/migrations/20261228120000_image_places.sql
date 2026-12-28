-- #392: images tied to places by our own scene descriptions (data/derived/image-scenes.jsonl), not
-- only by page image facts. One row per image URL and place, so a picture shown on several pages is
-- one row. `source` says where the link comes from, `via` how the describer knew. The image itself is
-- never stored: `image_url` points at the site, and `page_images` says which pages show it.
create table public.image_places (
  image_url text not null check (image_url like 'https://www.nykarlebyvyer.nu/%'),
  place_id  text not null references public.places (id) on delete cascade,
  -- page_fact: a page's image fact; scene: our description; both: they agree.
  source    text not null check (source in ('page_fact', 'scene', 'both')),
  -- For a scene link: the page ties it (page), seen in the picture (landmark), or a sameAs copy names
  -- it (same_as). Null for a page fact alone.
  via       text check (via in ('page', 'landmark', 'same_as')),
  check ((source = 'page_fact') = (via is null)),
  primary key (image_url, place_id)
);

create index image_places_place_idx on public.image_places (place_id);
alter table public.image_places enable row level security;

-- `button_old_images_from_here` reads `image_places` and gets a `via` column. A new return type
-- needs drop and create. `button_counts` calls it by name, so it needs no change.
drop function public.button_old_images_from_here(double precision, double precision, integer, integer);

-- 4. old-images-from-here: showable photos of a nearby place, with year. One row per image: the
-- nearest place, and the page whose image fact names that place when there is one, else the first
-- page (by url) that shows the image. `via` is 'page' when a page fact ties them, 'scene' when only
-- our description does.
create function public.button_old_images_from_here(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, image_url text, year integer,
               source_url text, page_title text, via text)
language sql stable security invoker set search_path = ''
as $$
  select * from (
    select distinct on (im.url) n.place_id, n.place_name, n.distance_m, im.url as image_url, f.year,
           pg.source_url, pg.title as page_title,
           case when ip.source = 'scene' then 'scene' else 'page' end as via
      from public.near_places(in_lat, in_lng, in_radius_m) n
      join public.image_places ip on ip.place_id = n.place_id
      join public.page_images im on im.url = ip.image_url and im.showable
      join public.pages pg on pg.source_url = im.page_url and pg.duplicate_of is null
      left join public.image_facts f on f.page_url = im.page_url and f.image_number = im.image_number
      left join public.image_fact_places fp on fp.image_id = f.id and fp.place_id = n.place_id
     order by im.url, n.distance_m, (fp.place_id is null), (f.year is null), pg.source_url
  ) s
  order by s.distance_m, s.image_url
  limit in_limit
$$;

revoke execute on function
  public.button_old_images_from_here(double precision, double precision, integer, integer)
  from public, anon, authenticated;
grant execute on function
  public.button_old_images_from_here(double precision, double precision, integer, integer)
  to service_role;
