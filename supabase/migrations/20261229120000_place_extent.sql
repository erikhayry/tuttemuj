-- #412: rank exact places before wide ones. A village is stored as one point, so near that point it
-- used to come before every building around the visitor.

-- exact: one spot; street: somewhere along it; wide: a village, district, island or water, whose
-- point is only a middle. `sync` writes it (`placeExtent` in packages/schema); the update below gives
-- the rows already here the same defaults, so the queries are right before the next sync too.
alter table public.places add column extent text not null default 'exact'
  check (extent in ('exact', 'street', 'wide'));
update public.places set extent = case
  when kind = 'street' then 'street'
  when kind in ('village', 'district', 'island', 'waterbody') then 'wide'
  else 'exact' end;

-- For sorting: the most exact first.
create function public.extent_rank(in_extent text)
returns integer
language sql immutable security invoker set search_path = ''
as $$
  select case in_extent when 'exact' then 0 when 'street' then 1 else 2 end
$$;

-- Every function below gets an `extent` column. A new return type needs drop and create.
-- `button_counts` calls them by name, so it needs no change.
drop function
  public.near_places(double precision, double precision, integer),
  public.button_who_lived_here(double precision, double precision, integer, integer),
  public.button_what_happened_here(double precision, double precision, integer, integer),
  public.button_stories_from_here(double precision, double precision, integer, integer),
  public.button_old_images_from_here(double precision, double precision, integer, integer),
  public.button_old_maps(double precision, double precision, integer, integer),
  public.button_what_was_here(double precision, double precision, integer, integer),
  public.button_who_worked_here(double precision, double precision, integer, integer),
  public.button_why_the_name(double precision, double precision, integer, integer),
  public.button_on_this_day(double precision, double precision, integer, integer, integer, integer),
  public.button_nearby(double precision, double precision, integer, integer);

-- The located places within `in_radius_m` of a point. The building block of the buttons.
create function public.near_places(in_lat double precision, in_lng double precision, in_radius_m integer)
returns table (place_id text, place_name text, kind text, distance_m double precision, extent text)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.name, p.kind,
         extensions.st_distance(p.location, o.g), p.extent
    from public.places p,
         (select extensions.st_setsrid(extensions.st_point(in_lng, in_lat), 4326)::extensions.geography as g) o
   where extensions.st_dwithin(p.location, o.g, in_radius_m)
$$;

-- The buttons. A fact tied to several places is shown under the most exact one, then the nearest.
-- Lists sort by extent, then distance. The two date lists keep their years in order and only put
-- wide places last. The limit comes after the sort, so wide places fill the slots that are left.

-- 1. who-lived-here: people who lived at or owned a place nearby, with years.
create function public.button_who_lived_here(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, person_name text,
               relation text, start_year integer, end_year integer, source_url text, page_title text)
language sql stable security invoker set search_path = ''
as $$
  select n.place_id, n.place_name, n.distance_m, n.extent, r.person_name, r.relation, r.start_year, r.end_year,
         pg.source_url, pg.title
    from public.near_places(in_lat, in_lng, in_radius_m) n
    join public.person_place_relations r on r.place_id = n.place_id and r.relation in ('lived', 'owned')
    join public.pages pg on pg.source_url = r.page_url and pg.duplicate_of is null
   order by public.extent_rank(n.extent), n.distance_m, n.place_id, r.start_year nulls last, r.person_name
   limit in_limit
$$;

-- 2. what-happened-here: events at nearby places, oldest first.
create function public.button_what_happened_here(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, event_id text, title text,
               year integer, month smallint, day smallint, end_year integer, circa boolean,
               description text, source_url text, page_title text)
language sql stable security invoker set search_path = ''
as $$
  select * from (
    select distinct on (e.id) n.place_id, n.place_name, n.distance_m, n.extent, e.id as event_id, e.title, e.year,
           e.month, e.day, e.end_year, e.circa, e.description, pg.source_url, pg.title as page_title
      from public.near_places(in_lat, in_lng, in_radius_m) n
      join public.event_places ep on ep.place_id = n.place_id
      join public.events e on e.id = ep.event_id
      join public.pages pg on pg.source_url = e.page_url and pg.duplicate_of is null
     order by e.id, public.extent_rank(n.extent), n.distance_m
  ) s
  order by (s.extent = 'wide'), s.year nulls last, s.month nulls last, s.day nulls last, s.event_id
  limit in_limit
$$;

-- 3. stories-from-here: pages of type story, or with a comic pitch, about nearby places.
create function public.button_stories_from_here(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, source_url text,
               title text, summary text, page_type text)
language sql stable security invoker set search_path = ''
as $$
  select * from (
    select distinct on (pg.source_url) n.place_id, n.place_name, n.distance_m, n.extent, pg.source_url, pg.title,
           pg.summary, pg.page_type
      from public.near_places(in_lat, in_lng, in_radius_m) n
      join public.page_places pp on pp.place_id = n.place_id
      join public.pages pg on pg.source_url = pp.page_url and pg.duplicate_of is null
     where pg.page_type = 'story' or pg.comic_candidate is not null
     order by pg.source_url, public.extent_rank(n.extent), n.distance_m
  ) s
  order by public.extent_rank(s.extent), s.distance_m, s.source_url
  limit in_limit
$$;

-- 4. old-images-from-here: showable photos of a nearby place, with year. One row per image: the
-- nearest place, and the page whose image fact names that place when there is one, else the first
-- page (by url) that shows the image. `via` is 'page' when a page fact ties them, 'scene' when only
-- our description does.
create function public.button_old_images_from_here(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, image_url text, year integer,
               source_url text, page_title text, via text)
language sql stable security invoker set search_path = ''
as $$
  select * from (
    select distinct on (im.url) n.place_id, n.place_name, n.distance_m, n.extent, im.url as image_url, f.year,
           pg.source_url, pg.title as page_title,
           case when ip.source = 'scene' then 'scene' else 'page' end as via
      from public.near_places(in_lat, in_lng, in_radius_m) n
      join public.image_places ip on ip.place_id = n.place_id
      join public.page_images im on im.url = ip.image_url and im.showable
      join public.pages pg on pg.source_url = im.page_url and pg.duplicate_of is null
      left join public.image_facts f on f.page_url = im.page_url and f.image_number = im.image_number
      left join public.image_fact_places fp on fp.image_id = f.id and fp.place_id = n.place_id
     order by im.url, public.extent_rank(n.extent), n.distance_m, (fp.place_id is null), (f.year is null), pg.source_url
  ) s
  order by public.extent_rank(s.extent), s.distance_m, s.image_url
  limit in_limit
$$;

-- 5. old-maps: map pages that show a nearby place.
create function public.button_old_maps(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, source_url text,
               title text, summary text)
language sql stable security invoker set search_path = ''
as $$
  select * from (
    select distinct on (pg.source_url) n.place_id, n.place_name, n.distance_m, n.extent, pg.source_url, pg.title, pg.summary
      from public.near_places(in_lat, in_lng, in_radius_m) n
      join public.page_places pp on pp.place_id = n.place_id
      join public.pages pg on pg.source_url = pp.page_url and pg.duplicate_of is null
     where pg.page_type = 'map'
     order by pg.source_url, public.extent_rank(n.extent), n.distance_m
  ) s
  order by public.extent_rank(s.extent), s.distance_m, s.source_url
  limit in_limit
$$;

-- 6. what-was-here: what nearby places used to be, with years.
create function public.button_what_was_here(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, use text,
               start_year integer, end_year integer, source_url text, page_title text)
language sql stable security invoker set search_path = ''
as $$
  select n.place_id, n.place_name, n.distance_m, n.extent, u.use, u.start_year, u.end_year, pg.source_url, pg.title
    from public.near_places(in_lat, in_lng, in_radius_m) n
    join public.place_uses u on u.place_id = n.place_id
    join public.pages pg on pg.source_url = u.page_url and pg.duplicate_of is null
   order by public.extent_rank(n.extent), n.distance_m, n.place_id, u.start_year nulls last, u.use
   limit in_limit
$$;

-- 7. who-worked-here: people who ran or worked at nearby places, and what the places were used for.
-- `person_name` and `relation` are set for people, `use` for uses; the other columns are null.
create function public.button_who_worked_here(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, person_name text,
               relation text, use text, start_year integer, end_year integer, source_url text, page_title text)
language sql stable security invoker set search_path = ''
as $$
  select * from (
    select n.place_id, n.place_name, n.distance_m, n.extent, r.person_name, r.relation, null::text as use,
           r.start_year, r.end_year, pg.source_url, pg.title
      from public.near_places(in_lat, in_lng, in_radius_m) n
      join public.person_place_relations r on r.place_id = n.place_id and r.relation in ('ran', 'worked')
      join public.pages pg on pg.source_url = r.page_url and pg.duplicate_of is null
    union all
    select n.place_id, n.place_name, n.distance_m, n.extent, null, null, u.use,
           u.start_year, u.end_year, pg.source_url, pg.title
      from public.near_places(in_lat, in_lng, in_radius_m) n
      join public.place_uses u on u.place_id = n.place_id
      join public.pages pg on pg.source_url = u.page_url and pg.duplicate_of is null
  ) s
  order by public.extent_rank(s.extent), s.distance_m, s.place_id, s.start_year nulls last, s.person_name nulls last, s.use nulls last
  limit in_limit
$$;

-- 8. why-the-name: where nearby place names come from.
create function public.button_why_the_name(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, name_origin text,
               source_url text, page_title text)
language sql stable security invoker set search_path = ''
as $$
  select n.place_id, n.place_name, n.distance_m, n.extent, pp.name_origin, pg.source_url, pg.title
    from public.near_places(in_lat, in_lng, in_radius_m) n
    join public.page_places pp on pp.place_id = n.place_id and pp.name_origin is not null
    join public.pages pg on pg.source_url = pp.page_url and pg.duplicate_of is null
   order by public.extent_rank(n.extent), n.distance_m, n.place_id, pg.source_url
   limit in_limit
$$;

-- 9. on-this-day: events at nearby places on a given day and month, any year. The caller passes the
-- date (in Finnish time), so the function does not depend on the server's time zone.
create function public.button_on_this_day(
  in_lat double precision, in_lng double precision, in_radius_m integer,
  in_month integer, in_day integer, in_limit integer default 50)
returns table (place_id text, place_name text, distance_m double precision, extent text, event_id text, title text,
               year integer, circa boolean, description text, source_url text, page_title text)
language sql stable security invoker set search_path = ''
as $$
  select * from (
    select distinct on (e.id) n.place_id, n.place_name, n.distance_m, n.extent, e.id as event_id, e.title, e.year,
           e.circa, e.description, pg.source_url, pg.title as page_title
      from public.near_places(in_lat, in_lng, in_radius_m) n
      join public.event_places ep on ep.place_id = n.place_id
      join public.events e on e.id = ep.event_id and e.month = in_month and e.day = in_day
      join public.pages pg on pg.source_url = e.page_url and pg.duplicate_of is null
     order by e.id, public.extent_rank(n.extent), n.distance_m
  ) s
  order by (s.extent = 'wide'), s.year nulls last, s.event_id
  limit in_limit
$$;

-- 10. nearby: other places close by that have pages to read, for walking on. `main_page` is the
-- place's main page when it is loaded and not a duplicate, else the first page (by url) about it.
create function public.button_nearby(
  in_lat double precision, in_lng double precision, in_radius_m integer, in_limit integer default 50)
returns table (place_id text, place_name text, kind text, distance_m double precision, extent text, lat double precision,
               lng double precision, page_count integer, main_page text)
language sql stable security invoker set search_path = ''
as $$
  select n.place_id, n.place_name, n.kind, n.distance_m, n.extent,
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
   order by public.extent_rank(n.extent), n.distance_m, n.place_id
   limit in_limit
$$;

-- Only the API server (service role) calls these.
revoke execute on function
  public.extent_rank(text),
  public.near_places(double precision, double precision, integer),
  public.button_who_lived_here(double precision, double precision, integer, integer),
  public.button_what_happened_here(double precision, double precision, integer, integer),
  public.button_stories_from_here(double precision, double precision, integer, integer),
  public.button_old_images_from_here(double precision, double precision, integer, integer),
  public.button_old_maps(double precision, double precision, integer, integer),
  public.button_what_was_here(double precision, double precision, integer, integer),
  public.button_who_worked_here(double precision, double precision, integer, integer),
  public.button_why_the_name(double precision, double precision, integer, integer),
  public.button_on_this_day(double precision, double precision, integer, integer, integer, integer),
  public.button_nearby(double precision, double precision, integer, integer)
  from public, anon, authenticated;
grant execute on function
  public.extent_rank(text),
  public.near_places(double precision, double precision, integer),
  public.button_who_lived_here(double precision, double precision, integer, integer),
  public.button_what_happened_here(double precision, double precision, integer, integer),
  public.button_stories_from_here(double precision, double precision, integer, integer),
  public.button_old_images_from_here(double precision, double precision, integer, integer),
  public.button_old_maps(double precision, double precision, integer, integer),
  public.button_what_was_here(double precision, double precision, integer, integer),
  public.button_who_worked_here(double precision, double precision, integer, integer),
  public.button_why_the_name(double precision, double precision, integer, integer),
  public.button_on_this_day(double precision, double precision, integer, integer, integer, integer),
  public.button_nearby(double precision, double precision, integer, integer)
  to service_role;
