-- The 8 cars that were on the first version of the site. Run once, after schema.sql.
-- Prices and mileage were not known, so they are left empty: add them in the admin page.

insert into public.vehicles
  (sort_order, reg, title, variant, year, colour, fuel, transmission, gears, seats, body, tags, video_id, video_duration)
values
  (1, 'WR16 ZLV', 'Hyundai i10 Go',          '1.0 petrol, Apple CarPlay, reversing camera', 2016, 'Red',    'Petrol', 'manual',    5, 5, 'small', '{ULEZ}',     '4mx1d7wQkxg', '13:06'),
  (2, 'WV17 BDU', 'Mitsubishi Outlander',    '2.2 diesel',                                  2017, 'Grey',   'Diesel', 'automatic', 6, 7, 'suv',   '{ULEZ}',     'iZJn5iF6WIE', '18:16'),
  (3, 'S31 TCS',  'Kia Sportage KX-4',       '1.7 diesel, Euro 6, top of the range',        2017, 'Red',    'Diesel', 'manual',    6, 5, 'suv',   '{ULEZ}',     'MFhAYL1ghgk', '15:56'),
  (4, 'EA68 BPV', 'Hyundai i800',            '2.5 diesel, cloth seats',                     2018, 'Silver', 'Diesel', 'manual',    6, 8, 'mpv',   '{ULEZ}',     'LQMusfTU1Ro', '14:41'),
  (5, 'EB19 GYO', 'Hyundai i800',            '2.5 diesel, Euro 6',                          2019, 'Black',  'Diesel', 'automatic', 5, 8, 'mpv',   '{ULEZ}',     'wopbiIf3dh0', '15:00'),
  (6, 'AY15 XON', 'Hyundai i10 Premium SE',  '1.0 petrol',                                  2015, 'Silver', 'Petrol', 'manual',    5, 5, 'small', '{ULEZ}',     'zPW7X9PnuBg', '11:27'),
  (7, 'HN67 MZY', 'Hyundai Kona Premium SE', '1.0 T-GDi petrol',                            2017, 'White',  'Petrol', 'manual',    6, 5, 'suv',   '{ULEZ}',     'ZAySTZEyQGs', '14:40'),
  (8, 'DY21 XLE', 'Mitsubishi L200',         '2.2 diesel pickup, 5 seats',                  2021, 'Blue',   'Diesel', 'automatic', 6, 5, 'suv',   '{ULEZ,4WD}', 'tvawrQIDDiM', '12:17');
