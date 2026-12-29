from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass

from . import DOMAIN

NAMES = {
    "generator_l1_voltage": "Generator L1 Voltage",
    "generator_l2_voltage": "Generator L2 Voltage",
    "shore_l1_voltage": "Shore L1 Voltage",
    "shore_l2_voltage": "Shore L2 Voltage",
    "main_board_battery_voltage": "Main Board Battery Voltage",
}


async def async_setup_platform(hass, config, async_add_entities, discovery_info=None):
    sim = hass.data[DOMAIN]
    async_add_entities([SimSensor(sim, key, name) for key, name in NAMES.items()])


class SimSensor(SensorEntity):
    _attr_should_poll = False
    _attr_force_update = True
    _attr_device_class = SensorDeviceClass.VOLTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = "V"

    def __init__(self, sim, key, name):
        self.sim, self.key = sim, key
        self._attr_name = name
        self._attr_unique_id = key
        self.entity_id = f"sensor.{key}"

    async def async_added_to_hass(self):
        self.sim.entities[self.key] = self

    @property
    def available(self):
        return self.key not in self.sim.offline

    @property
    def native_value(self):
        return self.sim.values[self.key]
