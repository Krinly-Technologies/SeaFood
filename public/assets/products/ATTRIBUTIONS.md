# Product photo attributions

Images uploaded to the hosted project's `product-images` bucket for the
initial 7-product catalogue seeding were sourced from Wikimedia Commons.
Each is reproduced here for the attribution that its license requires
(CC BY / CC BY-SA); none required this notice but it's recorded anyway.

| Product                   | Source                                                                                                                                                                                                                                     | License       | Author                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | --------------------------------------------- |
| Vanjaram (Seer Fish)      | [File:Scomberomorus_commerson.jpg](https://commons.wikimedia.org/wiki/File:Scomberomorus_commerson.jpg)                                                                                                                                    | Public domain | Robbie Cada (FishBase), modified by Grolltech |
| Sankara (Red Snapper)     | [File:Red_Snapper.jpg](https://commons.wikimedia.org/wiki/File:Red_Snapper.jpg)                                                                                                                                                            | CC BY-SA 3.0  | Geeklikepi                                    |
| Paal Sura (Milk Shark)    | [File:Rhizoprionodon_acutus_mangalore.jpg](https://commons.wikimedia.org/wiki/File:Rhizoprionodon_acutus_mangalore.jpg)                                                                                                                    | CC BY 2.0     | Karunakar Rayker                              |
| Tiger Prawns              | [File:CSIRO_ScienceImage_2992...jpg](https://commons.wikimedia.org/wiki/File:CSIRO_ScienceImage_2992_The_Giant_Tiger_Prawn.jpg)                                                                                                            | CC BY 3.0     | CSIRO                                         |
| Nattu Eral (Small Prawns) | [File:Palaemon_serratus_Croazia.jpg](https://commons.wikimedia.org/wiki/File:Palaemon_serratus_Croazia.jpg)                                                                                                                                | Public domain | Etrusko25                                     |
| Mud Crab                  | [File:CSIRO_ScienceImage_10696...jpg](https://commons.wikimedia.org/wiki/File:CSIRO_ScienceImage_10696_Mud_crabs_are_caught_measured_tagged_and_released_as_part_of_the_research_into_the_effectiveness_of_green_zones_in_Moreton_Bay.jpg) | CC BY 3.0     | Richard Pillans, CSIRO                        |
| Kanava (Squid)            | [File:Calamar_de_arrecifes...jpg](<https://commons.wikimedia.org/wiki/File:Calamar_de_arrecifes_(Sepioteuthis_lessoniana),_Nosy_Iranja,_Madagascar,_2025-09-17,_DD_134.jpg>)                                                               | CC BY-SA 4.0  | Diego Delso                                   |

A second round added 11 more species to round out the catalogue to the
business's full target fish list (see `supabase/seed.sql`). Downloaded copies
are staged locally at `public/assets/products/<slug>.{jpg,png}` — these are
**not** served from `/public`; they still need uploading through the admin
catalogue image uploader (same manual step as the first batch), because
`product_images.storage_path` always resolves through the hosted
`product-images` Supabase Storage bucket.

| Product          | Source                                                                                                                                                                                          | License       | Author                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------- |
| Anchovy           | [File:Dried_Indian_anchovy...jpg](<https://commons.wikimedia.org/wiki/File:Dried_Indian_anchovy_(Stolephorus_indicus).jpg>)                                                                    | CC0           | Sannidhishetty                     |
| Silver Pomfret    | [File:Pampus_argenteus_(RFEIMG-0339).jpg](https://commons.wikimedia.org/wiki/File:Pampus_argenteus_(RFEIMG-0339).jpg)                                                                          | Public domain | U.S. Food and Drug Administration  |
| Prawns            | [File:Seafood_crabs_legs_shrimp_food.jpg](https://commons.wikimedia.org/wiki/File:Seafood_crabs_legs_shrimp_food.jpg)                                                                          | Public domain | Jon Sullivan                       |
| Barracuda         | [File:Sphyraena_barracuda...jpg](<https://commons.wikimedia.org/wiki/File:Sphyraena_barracuda_(great_barracuda)_(Little_San_Salvador_Island,_Bahamas)_(16182815352).jpg>)                      | CC BY 2.0     | James St. John                     |
| Shark             | [File:FMIB_32883...jpeg](<https://commons.wikimedia.org/wiki/File:FMIB_32883_The_Bonito_Shark;_a_Rod_Catch_by_Mr_Sharp.jpeg>)                                                                   | Public domain | Charles Frederick Holder           |
| Indian Mackerel   | [File:Rastrelliger_kanagurta_(USNM-445241).jpg](https://commons.wikimedia.org/wiki/File:Rastrelliger_kanagurta_(USNM-445241).jpg)                                                             | Public domain | U.S. Food and Drug Administration  |
| Sardine           | [File:Indian_oil_sardine...jpg](<https://commons.wikimedia.org/wiki/File:Indian_oil_sardine_(Sardinella_longiceps).jpg>)                                                                       | CC0           | Sannidhishetty                     |
| Squid             | [File:Loligo_vulgaris.jpg](https://commons.wikimedia.org/wiki/File:Loligo_vulgaris.jpg)                                                                                                        | CC BY-SA 4.0  | Hans Hillewaert                    |
| Crab              | [File:Boiled_mud_crab...jpg](<https://commons.wikimedia.org/wiki/File:Boiled_mud_crab_(Scylla_serrata)_on_plate.jpg>)                                                                          | CC0           | JaredMcKenzie                      |
| Tuna              | [File:Unloading_catch_of_tuna_fish...jpg](<https://commons.wikimedia.org/wiki/File:Unloading_catch_of_tuna_fish,_Long_Beach_Island,_N._J._(8489483480).jpg>)                                    | CC BY 2.0     | Boston Public Library              |
| Pearl Spot        | [File:Etroplus_suratensis.jpg](https://commons.wikimedia.org/wiki/File:Etroplus_suratensis.jpg)                                                                                                | CC BY 2.0     | Peter Corbett                      |

These are placeholder/mock catalogue photos (species-representative stock
photography, not photos of Annai Fish World's own actual stock) added to
populate the newly-launched storefront with real product listings. Replace
with the business's own product photography via the admin "Products"
image uploader whenever that's available — nothing in the schema
distinguishes a stock photo from one taken in-house, so there's no cleanup
step required beyond re-uploading.
