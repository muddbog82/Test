"""Simulated RV light relays for trying the RV Lights card."""

from homeassistant import config_entries
from homeassistant.helpers import area_registry as ar, config_validation as cv, entity_registry as er

DOMAIN = "rv_lights_sim"
CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)

# (device, device area, name, entity area). A light and switch with the same name share state.
SWITCHES = [
    ("Main board", "Living Room", "Interior Lights", None),
    ("Main board", "Living Room", "Living Room Light", None),
    ("Main board", "Living Room", "Awning Lights", None),
    ("Main board", "Living Room", "Undercarriage Lights", None),
    ("Main board", "Living Room", "Water Pump", None),
    ("Main board", "Living Room", "Fuel Station Lights", None),
    ("Main board", "Living Room", "Heat", None),
    ("Main board", "Living Room", "Cool", None),
    ("Main board", "Living Room", "Front Awning Out", None),
    ("Master Bedroom", "Bedroom", "Master Bedroom AC", None),
    ("Master Bedroom", "Bedroom", "Master Bedroom Light", None),
    ("Master Bedroom", "Bedroom", "Camera System", "Outside"),
    ("Master Bedroom", "Bedroom", "Front Cap Exterior Lights", "Outside"),
    ("Garage Climate Controller", "Garage", "Garage AC", None),
    ("Garage Controller", "Garage", "Garage Interior Light 1", None),
    ("Garage Controller", "Garage", "Garage Interior Light 2", None),
    ("Garage Controller", "Garage", "Garage Exterior Lights", "Outside"),
]
LIGHTS = [
    ("Master Bedroom", "Bedroom", "Master Bedroom Light", None),
    ("Garage Climate Controller", "Garage", "Garage Light", None),
    ("Main board", "Living Room", "Awning Lights", "Outside"),
    ("Main board", "Living Room", "Fuel Station Lights", "Outside"),
    ("Main board", "Living Room", "Undercarriage Lights", "Outside"),
    ("Main board", "Living Room", "Rear Exterior Lights", "Outside"),
    ("Master Bedroom", "Bedroom", "Front Cap Exterior Lights", "Outside"),
]


def slug(name):
    return name.lower().replace(" ", "_")


async def async_setup(hass, config):
    hass.data[DOMAIN] = {"state": {}, "entities": {}, "offline": set(), "temps": {"refrigerator": 37.0, "freezer": 0.0}}
    hass.async_create_task(hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_IMPORT}, data={}))

    async def set_offline(call):
        sim = hass.data[DOMAIN]
        sim["offline"] = set(call.data.get("entity_id", []))
        for e in sim["entities"].values():
            e.async_write_ha_state()

    async def set_temp(call):
        sim = hass.data[DOMAIN]
        sim["temps"].update({k: float(v) for k, v in call.data.items()})
        for e in sim["entities"].values():
            e.async_write_ha_state()

    hass.services.async_register(DOMAIN, "set_offline", set_offline)
    hass.services.async_register(DOMAIN, "set_temp", set_temp)
    return True


async def async_setup_entry(hass, entry):
    await hass.config_entries.async_forward_entry_setups(entry, ["switch", "light", "sensor"])
    areas, ents = ar.async_get(hass), er.async_get(hass)
    for e in hass.data[DOMAIN]["entities"].values():
        if e.area:
            ents.async_update_entity(e.entity_id, area_id=areas.async_get_or_create(e.area).id)
    return True
