-- #176: the one page most about a place (PlaceEntity.mainPage, set by `entities:build`). A place card
-- links here first. No foreign key: the test fixture keeps only some pages, so the main page may be
-- missing from `pages`; `button_nearby` then falls back to the first page that mentions the place.
alter table public.places add column main_page text
  check (main_page like 'https://www.nykarlebyvyer.nu/%');

-- `button_nearby` gets a `main_page` column. A new return type needs drop and create.
drop function public.button_nearby(double precision, double precision, integer, integer);

-- 10. nearby: other places close by that have pages to read, for walking on. `main_page` is the
-- place's main page when it is loaded and not a duplicate, else the first page (by url) about it.
create function public.button_nearby(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, kind text, distance_m double precision, lat double precision,
               lng double precision, page_count integer, main_page text)
language sql stable security invoker set search_path = ''
as $$
  select n.place_id, n.place_name, n.kind, n.distance_m,
         extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
         c.page_count,
         coalesce(
           (select m.source_url from public.pages m
             where m.source_url = p.main_page and m.duplicate_of is null),
           c.first_page)
    from public.near_places(in_lat, in_lng, in_radius_m) n
    join public.places p on p.id = n.place_id
    join lateral (
      select count(*)::integer as page_count, min(pg.source_url) as first_page
        from public.page_places pp
        join public.pages pg on pg.source_url = pp.page_url and pg.duplicate_of is null
       where pp.place_id = n.place_id) c on c.page_count > 0
   order by n.distance_m, n.place_id
   limit in_limit
$$;

revoke execute on function public.button_nearby(double precision, double precision, integer, integer)
  from public, anon, authenticated;
grant execute on function public.button_nearby(double precision, double precision, integer, integer)
  to service_role;
