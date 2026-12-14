// The game's colour variants per species as switch positions (Zoopedia
// ColourmorphK = switch K+1), a fixed list so badges know them before the
// Zoopedia is read. Made by tools/make_colourlist.py from the
// "Zoopedia-Farben | ..." lines a Farb-Inventur start writes to the BreedLab
// log; the market inventory only checks it. Species ID (lower case, without
// "Animal_") -> { switch: name }. Empty until made.
export const COLOUR_SWITCHES = {
    "aardvark": {
        "1": "Albino"
    },
    "antelope_nyala": {
        "3": "Leucistic",
        "6": "Piebald"
    },
    "antelope_springbok": {
        "1": "White Morph",
        "2": "Coffee Morph",
        "3": "Ivory Morph",
        "4": "Black Morph",
        "5": "Copper Morph",
        "6": "King Morph"
    },
    "bear_eurasianbrown": {
        "1": "Leucistic"
    },
    "bear_grizzly": {
        "1": "Leucistic"
    },
    "beaver_eurasian": {
        "1": "Darker Variation"
    },
    "bison_european": {
        "3": "Leucistic"
    },
    "boar_wild": {
        "3": "Leucistic"
    },
    "buffalo_cape": {
        "1": "Albino"
    },
    "butterfly_monarch": {
        "3": "Leucistic"
    },
    "camel_bactrian": {
        "1": "Leucistic",
        "6": "Piebald"
    },
    "carp_koi": {
        "1": "Karasu",
        "2": "Tancho",
        "3": "Orenji Ogon",
        "4": "Asagi",
        "5": "Aka Matsuba",
        "6": "Bekko"
    },
    "cheetah": {
        "1": "Spotless",
        "2": "King Morph"
    },
    "chimpanzee_western": {
        "1": "Leucistic",
        "4": "Darker Variation"
    },
    "cichlid_blunthead": {
        "1": "Nkonde 'Yellow Rainbow'",
        "2": "Chaitika 'Blue Rainbow'",
        "3": "Kasanga 'Red Rainbow'",
        "4": "Murago",
        "5": "Bemba"
    },
    "constrictor_boa": {
        "1": "Albino"
    },
    "constrictor_yellowanaconda": {
        "1": "Albino"
    },
    "crocodile_saltwater": {
        "1": "Albino"
    },
    "damselfish_threespot": {
        "3": "White Morph",
        "4": "Pacific Ocean Morph"
    },
    "deer_red": {
        "3": "Leucistic",
        "4": "Melanistic"
    },
    "dog_africanwild": {
        "1": "Spotless"
    },
    "elephant_africansavannah": {
        "1": "Albino"
    },
    "elephant_indian": {
        "1": "Albino",
        "6": "Piebald"
    },
    "flamingo_greater": {
        "4": "Melanistic"
    },
    "frog_americanbull": {
        "1": "Albino"
    },
    "gazelle_thomsons": {
        "1": "Leucistic"
    },
    "gharial": {
        "1": "Leucistic"
    },
    "giraffe_masai": {
        "1": "Leucistic"
    },
    "giraffe_reticulated": {
        "1": "Leucistic",
        "2": "Spotless"
    },
    "gorilla_westernlowland": {
        "1": "Albino"
    },
    "gourami_giant": {
        "1": "Albino",
        "2": "Golden Morph"
    },
    "hippopotamus_common": {
        "1": "Leucistic",
        "3": "Leucistic"
    },
    "hyena_spotted": {
        "3": "Leucistic"
    },
    "lemur_ringtailed": {
        "1": "Leucistic"
    },
    "leopard_african": {
        "2": "Erythristic",
        "4": "Melanistic"
    },
    "lion_african": {
        "2": "Leucistic",
        "4": "Darker Variation"
    },
    "lizard_nilemonitor": {
        "1": "Albino"
    },
    "loach_clown": {
        "1": "Part-Leucistic",
        "3": "Olive Morph"
    },
    "lynx_eurasian": {
        "1": "Leucistic"
    },
    "meerkat": {
        "1": "Leucistic",
        "2": "Albino"
    },
    "orangutan_sumatran": {
        "1": "Albino"
    },
    "oryx_gemsbok": {
        "1": "Albino",
        "2": "Erythristic"
    },
    "ostrich_common": {
        "3": "Leucistic"
    },
    "otter_asiansmallclawed": {
        "1": "Albino"
    },
    "owl_longeared": {
        "1": "Albino"
    },
    "panda_giant": {
        "1": "Albino"
    },
    "panda_red": {
        "1": "Leucistic"
    },
    "penguin_african": {
        "1": "Brown Morph",
        "2": "Part-Leucistic",
        "3": "Albino"
    },
    "puffer_blackspotted": {
        "1": "Yellow Morph",
        "2": "Blue Morph",
        "6": "Piebald"
    },
    "ray_spottedeagle": {
        "1": "Leucistic"
    },
    "rudd_common": {
        "2": "Golden Morph"
    },
    "salamander_axolotl": {
        "1": "Melanistic",
        "2": "Leucistic",
        "3": "Albino",
        "4": "Xanthic",
        "5": "Part-Leucistic"
    },
    "salamander_fire": {
        "1": "Albino"
    },
    "shark_blacktipreef": {
        "1": "Leucistic",
        "6": "Piebald"
    },
    "shark_greathammerhead": {
        "1": "Albino"
    },
    "shark_indopacificleopard": {
        "1": "Albino",
        "2": "Darker Variation",
        "3": "Lighter Variation"
    },
    "shark_sandtiger": {
        "1": "Albino"
    },
    "sunfish_ocean": {
        "3": "Leucistic"
    },
    "surgeonfish_palette": {
        "1": "Indian Ocean Morph",
        "2": "Indian Ocean Morph"
    },
    "tapir_malayan": {
        "1": "Leucistic"
    },
    "tiger_sumatran": {
        "1": "Leucistic",
        "2": "Golden Morph",
        "3": "Pseudomelanistic"
    },
    "toucan_toco": {
        "1": "Part-Leucistic"
    },
    "trout_brown": {
        "2": "Olive Morph",
        "3": "Copper Morph"
    },
    "turtle_hawksbill": {
        "1": "Albino"
    },
    "viper_easternbrown": {
        "1": "Albino"
    },
    "viper_westerndiamondback": {
        "1": "Albino"
    },
    "warthog_common": {
        "1": "Leucistic"
    },
    "wildebeest_black": {
        "1": "Albino"
    },
    "wildebeest_blue": {
        "1": "Albino",
        "2": "Erythristic",
        "6": "King Morph"
    },
    "wolf_grey": {
        "1": "White Morph",
        "2": "Melanistic",
        "3": "Darker Variation"
    },
    "zebra_plains": {
        "1": "Erythristic",
        "2": "Amelanistic",
        "3": "Part-Melanistic",
        "4": "Pseudomelanistic"
    }
};
