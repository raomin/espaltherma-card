// ESPAltherma card and dashboard for Home Assistant: the live drawing of the heating installation of the
// ESPAltherma web page, fed by the entities ESPAltherma publishes through MQTT discovery.
//   card:      type: custom:espaltherma-card   (options: climate, power, energy, entities: {key: entity_id}, prefix, stats: top | bottom | false;
//              a visual editor offers them)
//   dashboard: strategy: {type: custom:espaltherma}   (options: climate, power, energy)
const VERSION = "1.0.38";

// Entities, by the ids ESPAltherma's discovery gives them (built from the English labels, the same everywhere);
// the Rotex definition names the leaving water and the 3-way valve its own way, the Hybrid, EBLQ 5-7kW and EWAQ ones
// the leaving water (and the Hybrid the room temperature), the ECH2O ones the water temperatures ("[HPSU] Tv inflow
// Temp (R1T)", "[HPSU] Tvbh inflow Temp after Buffer/BUH (R2T)", "[HPSU] Tr return Temp (R4T)"); the Altherma HT has
// its tank, its 3-way valve and its pump only among the values read on its indoor bus ("E0: DHW tank (C)", "E0: 3-way
// valve DHW", "E0: Pump"), the last two as 0 / 1 sensors
const FIND = {
  out: /^sensor\.espaltherma_.*outdoor_air_temp/, lw1: /^sensor\.espaltherma_(leaving_water_temp_before_buh|outlet_water_temp|outlet_water_heat_exch_temp|hpsu_tv_inflow_temp)/,
  lw2: /^sensor\.espaltherma_(leaving_water_temp_after_buh|outlet_water_buh_temp|hpsu_tvbh_inflow_temp|leaving_water_temp_hydrobox)/, r3t: /^sensor\.espaltherma_refrig_temp_liquid_side/,
  inlet: /^sensor\.espaltherma_(inlet_water_temp|hpsu_tr_return_temp)/, tank: /^sensor\.espaltherma_(dhw_tank_temp|e0_dhw_tank_c$)/,
  room: /^sensor\.espaltherma_(indoor_ambient_temp|rt_temp$)/, dhwSp: /^sensor\.espaltherma_dhw_setpoint$/,
  lwSp: /^sensor\.espaltherma_lw_setpoint_main/, rtSp: /^sensor\.espaltherma_rt_setpoint$/,
  inv: /^sensor\.espaltherma_inv_frequency/, invHz: /^sensor\.espaltherma_inv_comp_frequency/, amp: /^sensor\.espaltherma_inv_primary_current/,
  tankValve: /^sensor\.espaltherma_hpsu_tank_valve_position(?:_|$)/,
  v3: /^(binary_sensor\.espaltherma_(3way_valve|priority_to_domestic_water)|sensor\.espaltherma_e0_3way_valve_dhw$)/,
  pump: /^(binary_sensor\.espaltherma_water_pump_operation|sensor\.espaltherma_e0_pump$)/,
  flow: /^sensor\.espaltherma_flow_sensor/, bar: /^sensor\.espaltherma_water_pressure$/,
  // the Altherma Hybrid's sensor is in its gas boiler: the unit's own value reads 0 there, the board gives the boiler's
  boilerBar: /^sensor\.espaltherma_boiler_water_pressure/,
  // "Error type" of the outdoor unit, named "O/U Error type" once told apart from the indoor unit's "I/U Error type"
  // (ESPAltherma #617)
  mode: /^sensor\.espaltherma_operation_mode$/, err: /^sensor\.espaltherma_(ou_)?error_type$/, iuErr: /^sensor\.espaltherma_iu_error_type$/,
  defrost: /^binary_sensor\.espaltherma_defrost_operation$/,
  // the backup heater's two steps (the Rotex units name theirs "external heater")
  buh: /^binary_sensor\.espaltherma_(buh_step1|external_heater)/, buh2: /^binary_sensor\.espaltherma_buh_step2/,
  // two-zone units: the mixed zone's temperature after its valve, its pump, the direct zone's pump and target
  mixed: /^sensor\.espaltherma_mixed_water_temp/, mixedKit: /^sensor\.espaltherma_ekmik_bizone_kit_mixed_leaving_water/,
  // an ECH2O unit (its [HPSU] values): the Daikin board's "Mixed water temp." and room values are not its own
  hpsu: /^sensor\.espaltherma_hpsu_/,
  mainPump: /^binary_sensor\.espaltherma_main_pump$/,
  addPump: /^binary_sensor\.espaltherma_add_pump$/, lwSpAdd: /^sensor\.espaltherma_lw_setpoint_add/,
  // the hot water and leaving water targets, when the unit allows setting them (experimental options of ESPAltherma)
  dhwSet: /^number\.[a-z0-9_]*hot_water_target$/, lwtSet: /^number\.[a-z0-9_]*leaving_water_target$/,
  // the Altherma 4 has its refrigerant liquid side in the outdoor unit: the liquid pipe, when there is no R3T
  r6t: /^sensor\.espaltherma_liquid_pipe_tempr6t/,
  // the firmware update entity: on when the ESPAltherma site has a newer build (the board's daily check)
  fwUpdate: /^update\.espaltherma_firmware$/,
  // the energy and cycle figures ESPAltherma computes (its "Stats:" entities, from 2.0)
  cop: /^sensor\.espaltherma_stats_cop_estimated$/, heatKw: /^sensor\.espaltherma_stats_heat_output_kw$/, elecKw: /^sensor\.espaltherma_stats_electrical_input_estimated_kw$/,
  copHeat: /^sensor\.espaltherma_stats_cop_today_heating$/, copDhw: /^sensor\.espaltherma_stats_cop_today_hot_water$/,
  heatHeat: /^sensor\.espaltherma_stats_heat_today_heating_kwh$/, elecHeat: /^sensor\.espaltherma_stats_electricity_today_heating_kwh$/,
  heatDhw: /^sensor\.espaltherma_stats_heat_today_hot_water_kwh$/, elecDhw: /^sensor\.espaltherma_stats_electricity_today_hot_water_kwh$/,
  heatCool: /^sensor\.espaltherma_stats_heat_today_cooling_kwh$/,
  starts: /^sensor\.espaltherma_stats_compressor_starts_today$/, startsHour: /^sensor\.espaltherma_stats_compressor_starts_last_hour$/,
  runMin: /^sensor\.espaltherma_stats_compressor_run_today_min$/, lastRun: /^sensor\.espaltherma_stats_last_run_min$/, lastPause: /^sensor\.espaltherma_stats_last_pause_min$/,
  defrosts: /^sensor\.espaltherma_stats_defrosts_today$/,
  // the unit's own lifetime counters, read in the hydro board where ESPAltherma maps them ("Unit meter:" entities,
  // from 2.0.0-beta.26): the heat produced since the installation, the compressor hours per mode, the pump hours,
  // the compressor starts
  meterHeat: /^sensor\.espaltherma_unit_meter_heat_produced_kwh$/, hoursHeat: /^sensor\.espaltherma_unit_meter_compressor_hours_space_heating_h$/,
  hoursCool: /^sensor\.espaltherma_unit_meter_compressor_hours_space_cooling_h$/, hoursDhw: /^sensor\.espaltherma_unit_meter_compressor_hours_hot_water_h$/,
  hoursPump: /^sensor\.espaltherma_unit_meter_pump_hours_h$/, startsTotal: /^sensor\.espaltherma_unit_meter_compressor_starts$/,
};

const I18N = {"fr":{"3-way valve":"Vanne 3 voies","Aims for {n} °C":"Vise {n} °C","Backup heater":"Appoint électrique","COP now":"COP actuel","Compressor":"Compresseur","Compressor starts":"Démarrages du compresseur","Defrosts":"Dégivrages","Direct zone":"Zone directe","Flow":"Débit","Heat exchanger":"Échangeur","Heat pump out":"Sortie PAC","Heating today":"Chauffage aujourd'hui","Hot water":"Eau chaude","Hot water target":"Consigne d'eau chaude","Hot water today":"Eau chaude aujourd'hui","Indoor":"Intérieur","Indoor unit":"Unité intérieure","Last cycle":"Dernier cycle","Leaving":"Départ","Leaving water target":"Consigne de départ d'eau","Mixed water":"Eau mélangée","Mixed zone":"Zone mélangée","Outdoor unit":"Unité extérieure","Outside":"Extérieur","Pump off":"Pompe arrêtée","Pump on":"Pompe en marche","Refrigerant":"Réfrigérant","Resting":"Au repos","Return":"Retour","Since installation":"Depuis l'installation","Target {n}°":"Consigne {n}°","Water pressure":"Pression d'eau","Water temperature":"Température de l'eau","What the heat pump follows right now: the target, plus the shift and the room modulation set on the unit.":"Ce que la pompe à chaleur suit en ce moment : la consigne, plus le décalage et la modulation par l'ambiance réglés sur l'unité.","What the thermostat really aims for, after the limits of the unit.":"Ce que le thermostat vise réellement, après les limites de l'unité.","What the thermostat really aims for: at this outdoor temperature the heat pump reaches {n} °C on its own, the rest would need the booster heater.":"Ce que le thermostat vise réellement : à cette température extérieure, la pompe à chaleur atteint {n} °C par elle-même, le reste demanderait l'appoint électrique.","compressor off":"compresseur à l'arrêt","compressor off for {t}":"compresseur à l'arrêt depuis {t}","compressor {h} h":"compresseur {h} h","pump {h} h":"pompe {h} h","then {t} off":"puis {t} à l'arrêt","to the hot water":"vers l'eau chaude","to the house":"vers la maison","{heat} kW heat for {elec} kW":"{heat} kW de chaleur pour {elec} kW","{heat} kWh heat · {elec} kWh electricity":"{heat} kWh de chaleur · {elec} kWh d'électricité","{h} h {m} min":"{h} h {m} min","{m} min":"{m} min","{n} in the last hour · running {t} today":"{n} dans la dernière heure · {t} de marche aujourd'hui","{n} starts":"{n} démarrages"},"de":{"3-way valve":"3-Wege-Ventil","Aims for {n} °C":"Zielt auf {n} °C","Backup heater":"Heizstab","COP now":"COP jetzt","Compressor":"Verdichter","Compressor starts":"Verdichterstarts","Defrosts":"Abtauungen","Direct zone":"Direkte Zone","Flow":"Durchfluss","Heat exchanger":"Wärmetauscher","Heat pump out":"WP-Austritt","Heating today":"Heizen heute","Hot water":"Warmwasser","Hot water target":"Warmwasser-Sollwert","Hot water today":"Warmwasser heute","Indoor":"Innen","Indoor unit":"Innengerät","Last cycle":"Letzter Zyklus","Leaving":"Vorlauf","Leaving water target":"Vorlauf-Sollwert","Mixed water":"Mischwasser","Mixed zone":"Gemischte Zone","Outdoor unit":"Außengerät","Outside":"Außen","Pump off":"Pumpe aus","Pump on":"Pumpe an","Refrigerant":"Kältemittel","Resting":"In Ruhe","Return":"Rücklauf","Since installation":"Seit der Installation","Target {n}°":"Soll {n}°","Water pressure":"Wasserdruck","Water temperature":"Wassertemperatur","What the heat pump follows right now: the target, plus the shift and the room modulation set on the unit.":"Was die Wärmepumpe gerade verfolgt: der Sollwert plus die am Gerät eingestellte Verschiebung und Raummodulation.","What the thermostat really aims for, after the limits of the unit.":"Worauf der Thermostat tatsächlich zielt, nach den Grenzen des Geräts.","What the thermostat really aims for: at this outdoor temperature the heat pump reaches {n} °C on its own, the rest would need the booster heater.":"Worauf der Thermostat tatsächlich zielt: bei dieser Außentemperatur erreicht die Wärmepumpe allein {n} °C, der Rest bräuchte den Zusatzheizer.","compressor off":"Verdichter aus","compressor off for {t}":"Verdichter seit {t} aus","compressor {h} h":"Verdichter {h} h","pump {h} h":"Pumpe {h} h","then {t} off":"dann {t} aus","to the hot water":"zum Warmwasser","to the house":"zum Haus","{heat} kW heat for {elec} kW":"{heat} kW Wärme für {elec} kW","{heat} kWh heat · {elec} kWh electricity":"{heat} kWh Wärme · {elec} kWh Strom","{h} h {m} min":"{h} h {m} min","{m} min":"{m} min","{n} in the last hour · running {t} today":"{n} in der letzten Stunde · heute {t} gelaufen","{n} starts":"{n} Starts"},"it":{"3-way valve":"Valvola a 3 vie","Aims for {n} °C":"Punta a {n} °C","Backup heater":"Resistenza elettrica","COP now":"COP attuale","Compressor":"Compressore","Compressor starts":"Avvii del compressore","Defrosts":"Sbrinamenti","Direct zone":"Zona diretta","Flow":"Portata","Heat exchanger":"Scambiatore","Heat pump out":"Uscita PdC","Heating today":"Riscaldamento oggi","Hot water":"Acqua calda","Hot water target":"Temperatura desiderata acqua calda","Hot water today":"Acqua calda oggi","Indoor":"Interno","Indoor unit":"Unità interna","Last cycle":"Ultimo ciclo","Leaving":"Mandata","Leaving water target":"Temperatura di mandata desiderata","Mixed water":"Acqua miscelata","Mixed zone":"Zona miscelata","Outdoor unit":"Unità esterna","Outside":"Esterno","Pump off":"Pompa spenta","Pump on":"Pompa accesa","Refrigerant":"Refrigerante","Resting":"A riposo","Return":"Ritorno","Since installation":"Dall'installazione","Target {n}°":"Obiettivo {n}°","Water pressure":"Pressione dell'acqua","Water temperature":"Temperatura dell'acqua","What the heat pump follows right now: the target, plus the shift and the room modulation set on the unit.":"Ciò che la pompa di calore segue in questo momento: il valore desiderato, più lo scostamento e la modulazione ambiente impostati sull'unità.","What the thermostat really aims for, after the limits of the unit.":"Ciò a cui punta davvero il termostato, entro i limiti dell'unità.","What the thermostat really aims for: at this outdoor temperature the heat pump reaches {n} °C on its own, the rest would need the booster heater.":"Ciò a cui punta davvero il termostato: a questa temperatura esterna la pompa di calore raggiunge {n} °C da sola, per il resto servirebbe la resistenza ausiliaria.","compressor off":"compressore fermo","compressor off for {t}":"compressore fermo da {t}","compressor {h} h":"compressore {h} h","pump {h} h":"pompa {h} h","then {t} off":"poi {t} fermo","to the hot water":"verso l'acqua calda","to the house":"verso la casa","{heat} kW heat for {elec} kW":"{heat} kW di calore per {elec} kW","{heat} kWh heat · {elec} kWh electricity":"{heat} kWh di calore · {elec} kWh di elettricità","{h} h {m} min":"{h} h {m} min","{m} min":"{m} min","{n} in the last hour · running {t} today":"{n} nell'ultima ora · {t} di marcia oggi","{n} starts":"{n} avviamenti"},"es":{"3-way valve":"Válvula de 3 vías","Aims for {n} °C":"Busca {n} °C","Backup heater":"Resistencia de apoyo","COP now":"COP actual","Compressor":"Compresor","Compressor starts":"Arranques del compresor","Defrosts":"Desescarches","Direct zone":"Zona directa","Flow":"Caudal","Heat exchanger":"Intercambiador","Heat pump out":"Salida BdC","Heating today":"Calefacción hoy","Hot water":"Agua caliente","Hot water target":"Consigna de agua caliente","Hot water today":"Agua caliente hoy","Indoor":"Interior","Indoor unit":"Unidad interior","Last cycle":"Último ciclo","Leaving":"Impulsión","Leaving water target":"Consigna de impulsión","Mixed water":"Agua mezclada","Mixed zone":"Zona mezclada","Outdoor unit":"Unidad exterior","Outside":"Exterior","Pump off":"Bomba parada","Pump on":"Bomba en marcha","Refrigerant":"Refrigerante","Resting":"En reposo","Return":"Retorno","Since installation":"Desde la instalación","Target {n}°":"Consigna {n}°","Water pressure":"Presión del agua","Water temperature":"Temperatura del agua","What the heat pump follows right now: the target, plus the shift and the room modulation set on the unit.":"Lo que la bomba de calor sigue ahora mismo: la consigna, más el desplazamiento y la modulación por la temperatura ambiente ajustados en la unidad.","What the thermostat really aims for, after the limits of the unit.":"Lo que el termostato busca realmente, dentro de los límites de la unidad.","What the thermostat really aims for: at this outdoor temperature the heat pump reaches {n} °C on its own, the rest would need the booster heater.":"Lo que el termostato busca realmente: a esta temperatura exterior la bomba de calor alcanza {n} °C por sí sola, el resto necesitaría la resistencia de apoyo.","compressor off":"compresor parado","compressor off for {t}":"compresor parado desde hace {t}","compressor {h} h":"compresor {h} h","pump {h} h":"bomba {h} h","then {t} off":"luego {t} parado","to the hot water":"hacia el agua caliente","to the house":"hacia la casa","{heat} kW heat for {elec} kW":"{heat} kW de calor por {elec} kW","{heat} kWh heat · {elec} kWh electricity":"{heat} kWh de calor · {elec} kWh de electricidad","{h} h {m} min":"{h} h {m} min","{m} min":"{m} min","{n} in the last hour · running {t} today":"{n} en la última hora · {t} en marcha hoy","{n} starts":"{n} arranques"},"nl":{"3-way valve":"3-wegklep","Aims for {n} °C":"Mikt op {n} °C","Backup heater":"Back-upverwarming","COP now":"COP nu","Compressor":"Compressor","Compressor starts":"Compressorstarts","Defrosts":"Ontdooiingen","Direct zone":"Directe zone","Flow":"Debiet","Heat exchanger":"Warmtewisselaar","Heat pump out":"Uit warmtepomp","Heating today":"Verwarmen vandaag","Hot water":"Warm water","Hot water target":"Warmwater-setpoint","Hot water today":"Warm water vandaag","Indoor":"Binnen","Indoor unit":"Binnenunit","Last cycle":"Laatste cyclus","Leaving":"Aanvoer","Leaving water target":"Aanvoer-setpoint","Mixed water":"Mengwater","Mixed zone":"Gemengde zone","Outdoor unit":"Buitenunit","Outside":"Buiten","Pump off":"Pomp uit","Pump on":"Pomp aan","Refrigerant":"Koudemiddel","Resting":"In rust","Return":"Retour","Since installation":"Sinds de installatie","Target {n}°":"Gewenst {n}°","Water pressure":"Waterdruk","Water temperature":"Watertemperatuur","What the heat pump follows right now: the target, plus the shift and the room modulation set on the unit.":"Wat de warmtepomp nu volgt: het setpoint, plus de verschuiving en de ruimtemodulatie die op het toestel zijn ingesteld.","What the thermostat really aims for, after the limits of the unit.":"Waar de thermostaat werkelijk op mikt, na de grenzen van het toestel.","What the thermostat really aims for: at this outdoor temperature the heat pump reaches {n} °C on its own, the rest would need the booster heater.":"Waar de thermostaat werkelijk op mikt: bij deze buitentemperatuur haalt de warmtepomp zelf {n} °C, de rest zou de boosterverwarming moeten leveren.","compressor off":"compressor uit","compressor off for {t}":"compressor al {t} uit","compressor {h} h":"compressor {h} h","pump {h} h":"pomp {h} h","then {t} off":"daarna {t} uit","to the hot water":"naar boiler","to the house":"naar woning","{heat} kW heat for {elec} kW":"{heat} kW warmte voor {elec} kW","{heat} kWh heat · {elec} kWh electricity":"{heat} kWh warmte · {elec} kWh elektriciteit","{h} h {m} min":"{h} u {m} min","{m} min":"{m} min","{n} in the last hour · running {t} today":"{n} in het laatste uur · {t} gedraaid vandaag","{n} starts":"{n} starts"}};
// Texts of the dashboard that the web page does not have
const OWN = {
  fr: {"Mode": "Mode", "Error": "Erreur", "Current": "Courant", "Show above the drawing": "Afficher au-dessus du schéma", "Show below the drawing": "Afficher sous le schéma", "Heat output": "Chaleur fournie", "Electrical input": "Électricité absorbée", "Energy today": "Énergie du jour", "Heat, heating": "Chaleur, chauffage", "Electricity, heating": "Électricité, chauffage", "Heat, hot water": "Chaleur, eau chaude", "Electricity, hot water": "Électricité, eau chaude", "Starts today": "Démarrages du jour", "Open the web interface": "Ouvrir l'interface web", "Outdoor unit error": "Erreur unité extérieure", "Indoor unit error": "Erreur unité intérieure",
    "Lower the hot water target": "Baisser la consigne d'eau chaude", "Raise the hot water target": "Monter la consigne d'eau chaude",
    "Lower the leaving water target": "Baisser la consigne de départ d'eau", "Raise the leaving water target": "Monter la consigne de départ d'eau", "Update {v} available": "Mise à jour {v} disponible", "from your meter": "d'après votre compteur",
    "Power meter for the live COP (W or kW)": "Compteur de puissance pour le COP instantané (W ou kW)", "Thermostat": "Thermostat", "Day's figures": "Chiffres du jour", "Title": "Titre", "Entity id prefix (a board on another base topic)": "Préfixe des identifiants d'entité (carte sur un autre topic de base)", "Hidden": "Masqués", "Today from your meter": "Aujourd'hui d'après votre compteur", "Energy meter for the day's COP (kWh)": "Compteur d'énergie pour le COP du jour (kWh)", "no statistics for this entity yet": "pas encore de statistiques pour cette entité", "All entities": "Toutes les entités", "Every entity of this board in Home Assistant": "Toutes les entités de cette carte dans Home Assistant", "Since installation": "Depuis l'installation", "Heat since installation": "Chaleur depuis l'installation", "Pump hours": "Heures de pompe", "compressor {h} h": "compresseur {h} h", "pump {h} h": "pompe {h} h", "{n} starts": "{n} démarrages"},
  de: {"Mode": "Betriebsart", "Error": "Fehler", "Current": "Strom", "Show above the drawing": "Über der Zeichnung anzeigen", "Show below the drawing": "Unter der Zeichnung anzeigen", "Heat output": "Wärmeleistung", "Electrical input": "Stromaufnahme", "Energy today": "Energie heute", "Heat, heating": "Wärme, Heizen", "Electricity, heating": "Strom, Heizen", "Heat, hot water": "Wärme, Warmwasser", "Electricity, hot water": "Strom, Warmwasser", "Starts today": "Starts heute", "Open the web interface": "Weboberfläche öffnen", "Outdoor unit error": "Fehler Außengerät", "Indoor unit error": "Fehler Innengerät",
    "Lower the hot water target": "Warmwasser-Sollwert senken", "Raise the hot water target": "Warmwasser-Sollwert anheben",
    "Lower the leaving water target": "Vorlauf-Sollwert senken", "Raise the leaving water target": "Vorlauf-Sollwert anheben", "Update {v} available": "Update {v} verfügbar", "from your meter": "laut Ihrem Zähler",
    "Power meter for the live COP (W or kW)": "Leistungsmesser für den aktuellen COP (W oder kW)", "Thermostat": "Thermostat", "Day's figures": "Tageswerte", "Title": "Titel", "Entity id prefix (a board on another base topic)": "Präfix der Entitäts-IDs (Board auf einem anderen Basis-Topic)", "Hidden": "Ausgeblendet", "Today from your meter": "Heute laut Ihrem Zähler", "Energy meter for the day's COP (kWh)": "Energiezähler für den Tages-COP (kWh)", "no statistics for this entity yet": "noch keine Statistiken für diese Entität", "All entities": "Alle Entitäten", "Every entity of this board in Home Assistant": "Alle Entitäten dieses Boards in Home Assistant", "Since installation": "Seit der Installation", "Heat since installation": "Wärme seit der Installation", "Pump hours": "Pumpenstunden", "compressor {h} h": "Verdichter {h} h", "pump {h} h": "Pumpe {h} h", "{n} starts": "{n} Starts"},
  it: {"Mode": "Modalità", "Error": "Errore", "Current": "Corrente", "Show above the drawing": "Mostra sopra lo schema", "Show below the drawing": "Mostra sotto lo schema", "Heat output": "Calore fornito", "Electrical input": "Elettricità assorbita", "Energy today": "Energia di oggi", "Heat, heating": "Calore, riscaldamento", "Electricity, heating": "Elettricità, riscaldamento", "Heat, hot water": "Calore, acqua calda", "Electricity, hot water": "Elettricità, acqua calda", "Starts today": "Avvii di oggi", "Open the web interface": "Aprire l'interfaccia web", "Outdoor unit error": "Errore unità esterna", "Indoor unit error": "Errore unità interna",
    "Lower the hot water target": "Abbassare la temperatura desiderata dell'acqua calda", "Raise the hot water target": "Alzare la temperatura desiderata dell'acqua calda",
    "Lower the leaving water target": "Abbassare la temperatura di mandata desiderata", "Raise the leaving water target": "Alzare la temperatura di mandata desiderata", "Update {v} available": "Aggiornamento {v} disponibile", "from your meter": "dal vostro contatore",
    "Power meter for the live COP (W or kW)": "Misuratore di potenza per il COP istantaneo (W o kW)", "Thermostat": "Termostato", "Day's figures": "Dati del giorno", "Title": "Titolo", "Entity id prefix (a board on another base topic)": "Prefisso degli id delle entità (scheda su un altro topic di base)", "Hidden": "Nascosti", "Today from your meter": "Oggi dal vostro contatore", "Energy meter for the day's COP (kWh)": "Contatore di energia per il COP del giorno (kWh)", "no statistics for this entity yet": "ancora nessuna statistica per questa entità", "All entities": "Tutte le entità", "Every entity of this board in Home Assistant": "Tutte le entità di questa scheda in Home Assistant", "Since installation": "Dall'installazione", "Heat since installation": "Calore dall'installazione", "Pump hours": "Ore della pompa", "compressor {h} h": "compressore {h} h", "pump {h} h": "pompa {h} h", "{n} starts": "{n} avviamenti"},
  es: {"Mode": "Modo", "Error": "Error", "Current": "Corriente", "Show above the drawing": "Mostrar encima del esquema", "Show below the drawing": "Mostrar debajo del esquema", "Heat output": "Calor entregado", "Electrical input": "Electricidad consumida", "Energy today": "Energía de hoy", "Heat, heating": "Calor, calefacción", "Electricity, heating": "Electricidad, calefacción", "Heat, hot water": "Calor, agua caliente", "Electricity, hot water": "Electricidad, agua caliente", "Starts today": "Arranques de hoy", "Open the web interface": "Abrir la interfaz web", "Outdoor unit error": "Error unidad exterior", "Indoor unit error": "Error unidad interior",
    "Lower the hot water target": "Bajar la consigna de agua caliente", "Raise the hot water target": "Subir la consigna de agua caliente",
    "Lower the leaving water target": "Bajar la consigna de impulsión", "Raise the leaving water target": "Subir la consigna de impulsión", "Update {v} available": "Actualización {v} disponible", "from your meter": "según su contador",
    "Power meter for the live COP (W or kW)": "Medidor de potencia para el COP instantáneo (W o kW)", "Thermostat": "Termostato", "Day's figures": "Cifras del día", "Title": "Título", "Entity id prefix (a board on another base topic)": "Prefijo de los id de entidad (placa en otro topic base)", "Hidden": "Ocultos", "Today from your meter": "Hoy según su contador", "Energy meter for the day's COP (kWh)": "Contador de energía para el COP del día (kWh)", "no statistics for this entity yet": "aún no hay estadísticas para esta entidad", "All entities": "Todas las entidades", "Every entity of this board in Home Assistant": "Todas las entidades de esta placa en Home Assistant", "Since installation": "Desde la instalación", "Heat since installation": "Calor desde la instalación", "Pump hours": "Horas de la bomba", "compressor {h} h": "compresor {h} h", "pump {h} h": "bomba {h} h", "{n} starts": "{n} arranques"},
  nl: {"Mode": "Modus", "Error": "Fout", "Current": "Stroom", "Show above the drawing": "Boven de tekening tonen", "Show below the drawing": "Onder de tekening tonen", "Heat output": "Geleverde warmte", "Electrical input": "Opgenomen elektriciteit", "Energy today": "Energie vandaag", "Heat, heating": "Warmte, verwarmen", "Electricity, heating": "Elektriciteit, verwarmen", "Heat, hot water": "Warmte, warm water", "Electricity, hot water": "Elektriciteit, warm water", "Starts today": "Starts vandaag", "Open the web interface": "Webinterface openen", "Outdoor unit error": "Fout buitenunit", "Indoor unit error": "Fout binnenunit",
    "Lower the hot water target": "Warmwater-setpoint verlagen", "Raise the hot water target": "Warmwater-setpoint verhogen",
    "Lower the leaving water target": "Aanvoer-setpoint verlagen", "Raise the leaving water target": "Aanvoer-setpoint verhogen", "Update {v} available": "Update {v} beschikbaar", "from your meter": "volgens uw meter",
    "Power meter for the live COP (W or kW)": "Vermogensmeter voor de actuele COP (W of kW)", "Thermostat": "Thermostaat", "Day's figures": "Dagcijfers", "Title": "Titel", "Entity id prefix (a board on another base topic)": "Voorvoegsel van de entiteit-id's (bord op een ander basistopic)", "Hidden": "Verborgen", "Today from your meter": "Vandaag volgens uw meter", "Energy meter for the day's COP (kWh)": "Energiemeter voor de dag-COP (kWh)", "no statistics for this entity yet": "nog geen statistieken voor deze entiteit", "All entities": "Alle entiteiten", "Every entity of this board in Home Assistant": "Alle entiteiten van dit bord in Home Assistant", "Since installation": "Sinds de installatie", "Heat since installation": "Warmte sinds de installatie", "Pump hours": "Pompuren", "compressor {h} h": "compressor {h} h", "pump {h} h": "pomp {h} h", "{n} starts": "{n} starts"},
};

// Shrinks an SVG text to max units wide (translations can be longer than the English the drawing was made for)
const fit = (el, max) => { el.style.fontSize = ''; const w = el.getComputedTextLength ? el.getComputedTextLength() : 0;
  if (w > max) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * max / w).toFixed(1) + 'px'; };

// An entity's name as Home Assistant lists it under its device: the friendly name without the device's name in front
function entityName(hass, id) {
  const st = id && hass.states[id];
  if (!st) return "";
  const s = String(st.attributes.friendly_name || "").trim();
  const reg = hass.entities && hass.entities[id], dev = reg && hass.devices && hass.devices[reg.device_id];
  const d = String(dev && (dev.name_by_user || dev.name) || "").trim();
  return d && s.length > d.length + 1 && s.toLowerCase().startsWith(d.toLowerCase() + " ") ? s.slice(d.length + 1) : s;
}
function tr(hass, s, p) {
  const lang = ((hass && (hass.locale && hass.locale.language || hass.language)) || "en").slice(0, 2);
  let r = (I18N[lang] && I18N[lang][s]) || (OWN[lang] && OWN[lang][s]) || s;
  if (p) r = r.replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? p[k] : m));
  return r;
}

// Midnight of the current day in a time zone (Home Assistant's: the browser may sit in another one)
function midnightIn(tz) {
  const now = new Date();
  try {
    const parts = d => Object.fromEntries(new Intl.DateTimeFormat("en-US", {timeZone: tz, hour12: false, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric"})
      .formatToParts(d).filter(x => x.type !== "literal").map(x => [x.type, parseInt(x.value, 10)]));
    const offset = d => { const p = parts(d); return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(d.getTime() / 1000) * 1000; };
    const p = parts(now), day = Date.UTC(p.year, p.month - 1, p.day);
    return new Date(day - offset(new Date(day - offset(now)))); // the zone's offset at that midnight, not now (a DST day)
  } catch (e) { now.setHours(0, 0, 0, 0); return now; }
}

function findEntities(hass, config) {
  const ids = Object.keys(hass.states);
  const e = {};
  // Several ids can match (a renamed value leaves its old entity behind, without a value): prefer a live one
  const live = id => { const st = hass.states[id].state; return st !== "" && st !== "unknown" && st !== "unavailable" ? 1 : 0; };
  // A board on another base topic has its ids prefixed with it (espaltherma-odu -> sensor.espaltherma_odu_...):
  // the prefix option puts that in place of "espaltherma"
  const prefix = config && config.prefix ? String(config.prefix).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") : "";
  const own = re => prefix && prefix !== "espaltherma" ? new RegExp(re.source.replace(/espaltherma_/g, prefix + "_")) : re;
  for (const [k, re] of Object.entries(FIND)) e[k] = ids.filter(id => own(re).test(id)).sort((a, b) => live(b) - live(a))[0];
  if (!e.r3t && e.r6t) e.r3t = e.r6t;
  Object.assign(e, (config && config.entities) || {});
  return e;
}

function defaultClimate(hass) {
  if (hass.states["climate.altherma"]) return "climate.altherma";
  // Daikin's own integration also exposes "leaving water offset" climates: not room thermostats
  const ids = Object.keys(hass.states).filter(id => id.startsWith("climate.") && /altherma|heat_?pump|daikin/i.test(id) && !/offset|leaving_?water/i.test(id));
  return ids.find(id => /room/i.test(id)) || ids[0];
}

// Water colour: blue (15°) to red (55°), the scale of the ESPAltherma web page
const SCALE = {light: ["#2e86de", "#737fb9", "#9e7494", "#c1626c", "#e0433a"], dark: ["#4f9cf0", "#8995ce", "#b18aaa", "#d37b85", "#f2645a"]};
function tcol(v, dark) {
  if (v == null || isNaN(v)) return "var(--divider-color)";
  const s = SCALE[dark ? "dark" : "light"].map(h => [1, 3, 5].map(j => parseInt(h.slice(j, j + 2), 16)));
  const x = Math.max(0, Math.min(1, (v - 15) / 40)) * 4, i = Math.min(3, Math.floor(x));
  return "rgb(" + s[i].map((c, j) => Math.round(c + (s[i + 1][j] - c) * (x - i))) + ")";
}

const TAGS = [["Outside", "out", 40, 118, 84], ["Heat pump out", "lw1", 342, 172, 110], ["Leaving", "lw2", 340, 38, 84],
  ["Refrigerant", "r3t", 156, 342, 96], ["Return", "inlet", 312, 418, 84], ["Flow", "flow", 316, 468, 98]];

const STYLE = `
:host{--ea-card:var(--ha-card-background,var(--card-background-color,#fff));--ea-ink:var(--primary-text-color);--ea-ink2:var(--secondary-text-color);
--ea-line:var(--divider-color);--ea-soft:var(--secondary-background-color);--ea-soft:color-mix(in srgb,var(--ea-ink) 7%,var(--ea-card));--ea-hot:#e0433a;--ea-cold:#2e86de;--ea-refr:#7d8597}
:host([dark]){--ea-hot:#f2645a;--ea-cold:#4f9cf0;--ea-refr:#979dac}
ha-card{padding:8px;overflow:hidden;position:relative;display:flex;flex-direction:column}
.lnk{position:absolute;top:10px;right:14px;font-size:12px;color:var(--ea-ink2);text-decoration:none;opacity:.75}.lnk:hover{opacity:1;text-decoration:underline}.lnk.dev{right:auto;left:14px}
.wrap{overflow-x:auto}
svg{display:block;width:100%;height:auto;min-width:min(480px,100vw - 32px)} /* fits a phone's width instead of being cut */
.pipe{fill:none;stroke-width:7;stroke-linecap:round;stroke-linejoin:round;transition:stroke .8s}
.fl{fill:none;stroke:var(--ea-card);stroke-width:2.4;stroke-dasharray:2 16;stroke-linecap:round;opacity:0}
.flowing .act .fl{opacity:.95;animation:fl .9s linear infinite}
@keyframes fl{to{stroke-dashoffset:-18}}
.br{transition:opacity .6s}.br:not(.act){opacity:.28}
#gZones,.bz{display:none}svg.bizone #gZones,svg.bizone .bz{display:block}
svg.bizone #pSpace,svg.bizone #pSpace+.fl,svg.bizone #bSpace,svg.bizone #pLoop,svg.bizone #pLoop+.fl,svg.bizone .sz{display:none}svg.bizone #gGauge{transform:translate(-48px,-435px)}svg.bizone #gPump{transform:translate(60px,0)}
#gZones .zoff{opacity:.3}#gZones .zoff .fl{animation:none;opacity:0}
/* no hot water tank or no room thermostat (none of their entities): left out, the supply joins the house */
svg.nodhw .dhw,svg.noroom .room,#pJoin,#pJoin+.fl{display:none}svg.nodhw #pJoin,svg.nodhw #pJoin+.fl{display:block}
.eq{fill:var(--ea-card);stroke:var(--ea-ink2);stroke-width:1.6}
.ln{fill:none;stroke:var(--ea-ink2);stroke-width:1.5}
.area{fill:var(--ea-soft);stroke:none}
.tag rect{fill:var(--ea-card);stroke:var(--ea-line);stroke-width:1.2}
.tag,.click,.btn{cursor:pointer}
.step rect{fill:var(--ea-card);stroke:var(--ea-line);stroke-width:1.2}.step .half{fill:transparent}.btn:hover .half{fill:var(--ea-soft)}.btn:active .half{fill:var(--ea-line)}
.step .sep{stroke:var(--ea-line);stroke-width:1}.step .sym{stroke:var(--ea-ink2);stroke-width:1.6;fill:none;stroke-linecap:round}
#gDhwSet,#gLwtSet,.eff{display:none}svg.cansetdhw #gDhwSet,svg.cansetlwt #gLwtSet,.eff.on{display:block}
svg.bizone #gLwtSet{display:none}
.step .half{transition:fill .15s}
.tl{font:600 12px var(--paper-font-body1_-_font-family,sans-serif);fill:var(--ea-ink2)}
.tv{font:600 18px var(--paper-font-body1_-_font-family,sans-serif);fill:var(--ea-ink)}
.tb{font:600 38px var(--paper-font-body1_-_font-family,sans-serif);fill:var(--ea-ink)}
.ts{font:500 13px var(--paper-font-body1_-_font-family,sans-serif);fill:var(--ea-ink2)}
#fan{transform-origin:95px 238px;animation:drift 26s ease-in-out infinite}
.fanon #fan{animation:spin 1.6s linear infinite}
@keyframes drift{0%{transform:rotate(0)}10%{transform:rotate(8deg)}18%{transform:rotate(6deg)}34%{transform:rotate(38deg)}42%{transform:rotate(44deg)}50%{transform:rotate(41deg)}68%{transform:rotate(82deg)}80%{transform:rotate(96deg)}90%{transform:rotate(104deg)}100%{transform:rotate(120deg)}}
@keyframes spin{to{transform:rotate(360deg)}}
.valve path{fill:var(--ea-card);stroke:var(--ea-ink2);stroke-width:1.5}.valve path.shut{fill:var(--ea-ink2)}
.comp #comp{fill:var(--primary-color);stroke:var(--primary-color)}
.buhon #buh{fill:var(--primary-color);stroke:var(--primary-color)}
.sens{fill:var(--ea-ink2)}
@media (prefers-reduced-motion:reduce){.flowing .act .fl,#fan{animation:none!important}}
.today{display:none;position:relative;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0 20px;margin:6px 10px 2px;padding-right:26px;border-top:1px solid var(--ea-line);font-family:var(--paper-font-body1_-_font-family,sans-serif)}
.today.on{display:grid}
ha-card.stats-top .today{order:-1;border-top:0;border-bottom:1px solid var(--ea-line);margin:28px 10px 6px}
.today .flip{position:absolute;right:-4px;top:6px;width:26px;height:26px;padding:0;border:0;border-radius:8px;background:var(--ea-soft);color:var(--ea-ink);cursor:pointer;opacity:.8}.today .flip:hover{opacity:1}.today .flip svg{display:block;width:18px;height:18px;min-width:0;margin:auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round} /* min-width: the drawing's svg rule reaches it */
.today>div{padding:10px 0 8px;cursor:pointer}
.today .k{font-size:12px;font-weight:600;color:var(--ea-ink2)}
.today .v{font-size:24px;font-weight:600;color:var(--ea-ink);line-height:1.15;margin-top:2px}.today .v small{font-size:12px;font-weight:500;color:var(--ea-ink2);margin-left:4px}
.today .s{font-size:12px;color:var(--ea-ink2);margin-top:2px}`;

const SVG = `<svg viewBox="0 0 800 560" role="img">
<defs><linearGradient id="lg"><stop offset="0" class="s0"/><stop offset=".25" class="s1"/><stop offset=".5" class="s2"/><stop offset=".75" class="s3"/><stop offset="1" class="s4"/></linearGradient></defs>
<rect class="area" x="190" y="30" width="340" height="515" rx="26"/>
<text class="tl" x="210" y="56" data-t="Indoor unit"></text>
<text class="tl" x="95" y="392" text-anchor="middle" data-t="Outdoor unit"></text>
<rect class="eq" x="20" y="170" width="150" height="190" rx="18"/>
<circle class="ln" cx="95" cy="238" r="48"/>
<g id="fan" style="fill:var(--ea-cold);opacity:.8"><ellipse cx="95" cy="215" rx="8" ry="20"/><ellipse cx="95" cy="215" rx="8" ry="20" transform="rotate(120 95 238)"/><ellipse cx="95" cy="215" rx="8" ry="20" transform="rotate(240 95 238)"/></g>
<circle cx="95" cy="238" r="5" class="eq"/>
<g class="click" data-key="inv"><rect class="eq" x="33" y="310" width="13" height="30" rx="6.5"/><path class="ln" d="M46 331H52"/>
<rect class="eq" id="comp" x="52" y="300" width="30" height="50" rx="12"/>
<text class="tl" x="92" y="318" id="lComp" data-t="Compressor"></text>
<text class="tv" x="92" y="340" id="sInv"></text></g>
<path d="M170 240H230M170 330H230" style="stroke:var(--ea-refr);stroke-width:7;fill:none;stroke-linecap:round"/>
<path d="M170 240H230M170 330H230" style="stroke:var(--ea-card);stroke-width:3;fill:none"/>
<circle class="sens" cx="206" cy="330" r="4.5"/>
<rect class="eq" x="230" y="200" width="40" height="160" rx="8"/>
<path class="ln" d="M234 212l32 12-32 12 32 12-32 12 32 12-32 12 32 12-32 12 32 12-32 12 32 12"/>
<text class="tl" x="250" y="192" text-anchor="middle" data-t="Heat exchanger"></text>
<g id="gMain" class="br act"><path class="pipe" id="pSup" d="M270 220H330V90H470"/><path class="pipe" id="pRet" d="M572 525H300V340H270"/></g>
<g class="click" id="gBuh" data-key="buh"><rect class="eq" id="buh" x="318" y="108" width="24" height="54" rx="8"/>
<path class="ln" d="M330 114v4l-6 4 12 6-12 6 12 6-12 6 6 4v6" style="stroke:var(--ea-hot)"/>
<text class="tl" x="310" y="140" text-anchor="end" data-t="Backup heater"></text></g>
<g class="click dhw" data-key="tank"><rect class="eq" x="590" y="28" width="150" height="236" rx="34"/>
<rect id="tankFill" x="594" y="32" width="142" height="228" rx="31" style="opacity:.2"/></g>
<path class="eq" d="M580 360L685 292L790 360V540H580Z" style="stroke-linejoin:round"/>
<path class="ln bz" d="M580 452H790"/>
<g id="gDhw" class="br dhw"><path class="pipe" id="pDhw" d="M494 90H598"/>
<path class="pipe" id="pCoil" style="stroke-width:4.5" d="M598 90l40 10-36 14 36 14-36 14 36 14-36 14 36 14-36 14 36 14-36 14-12 4"/>
<path class="pipe" id="pDhwR" d="M590 232H555V525"/></g>
<path id="bSpace" class="dhw" d="M547 400H563" style="stroke:var(--ea-card);stroke-width:14"/>
<path class="bz dhw" d="M547 380H563M547 424H563M547 470H563" style="stroke:var(--ea-card);stroke-width:14"/>
<g id="gSp" class="br act"><path class="pipe" id="pJoin" d="M470 90H482V102"/><path class="pipe" id="pSpace" d="M482 102V400H600V485"/><path class="pipe" id="pLoop" style="stroke-width:4.5" d="M600 485H770V498H612V511H770V525H572"/>
<g id="gZones"><path class="pipe" id="pTrunk" d="M482 102V415"/>
<g id="gDirect" class="click" data-key="addPump"><path class="pipe" id="pDirect" d="M482 380H598"/>
<rect class="eq" x="598" y="372" width="50" height="40" rx="4"/><path class="ln" d="M607 378V406M615 378V406M623 378V406M631 378V406M639 378V406"/>
<path class="pipe" id="pDirectR" d="M598 402H572V525"/></g>
<path d="M565 424H579M565 470H579" style="stroke:var(--ea-card);stroke-width:14"/>
<g id="gMixed"><g class="click" data-key="mainPump"><path class="pipe" id="pMixed" d="M494 424H600V476"/>
<path class="pipe" id="pLoopM" style="stroke-width:4.5" d="M600 476H686V490H612V504H686V518H600"/>
<path class="pipe" id="pMixedR" d="M600 518H588V470H455V525"/>
<path class="pipe" id="pBypass" d="M482 470V433"/>
<g id="gCheck"><path d="M447 488h16l-8 12z" style="fill:var(--ea-ink2)"/><path class="ln" d="M447 503h16"/></g>
<circle class="sens" cx="528" cy="424" r="4.5"/>
<circle class="eq" cx="525" cy="470" r="9"/><path d="M516 470l13-7.5v15z" style="fill:var(--ea-ink2)"/>
<g class="valve"><path d="M473 415H491L482 424Z"/><path d="M473 433H491L482 424Z"/><path d="M494 415V433L482 424Z"/></g></g>
<g class="click" data-key="mixed"><text class="tl" x="474" y="386" text-anchor="end" data-t="Mixed water"></text>
<text class="tv" x="474" y="404" text-anchor="end"><tspan id="sMixed"></tspan><tspan class="ts" dx="6" id="sLwSpMix"></tspan></text></g></g></g></g>
<g class="valve dhw"><path id="vL" d="M470 81V99L482 90Z"/><path id="vR" class="shut" d="M494 81V99L482 90Z"/><path id="vB" d="M473 102H491L482 90Z"/></g>
<text class="tl dhw" x="494" y="128" data-t="3-way valve"></text><text class="ts dhw" x="494" y="145" id="sV3"></text>
<g id="gPump"><circle class="eq" cx="440" cy="525" r="16"/><path d="M425 525l21-12v24z" style="fill:var(--ea-ink2)"/>
<text class="tl" x="440" y="556" text-anchor="middle" id="sPump"></text></g>
<g class="click" id="gGauge" data-key="bar"><path class="ln" d="M500 506V525"/><circle class="eq" cx="500" cy="492" r="14"/><path id="needle" class="ln" style="stroke:var(--ea-hot);stroke-width:2.2" d="M500 492L491 499"/>
<text class="tv" x="500" y="468" text-anchor="middle" id="sBar"></text></g>
<rect x="346" y="519" width="14" height="12" rx="3" style="fill:var(--ea-ink2)"/>
<circle class="sens" cx="330" cy="190" r="4.5"/><circle class="sens" cx="390" cy="90" r="4.5"/><circle class="sens" cx="300" cy="440" r="4.5"/>
<g id="tags"></g>
<g id="gLwtSet" class="step click" data-key="lwtSet"><rect x="438" y="45" width="124" height="26" rx="13"/><path class="sep" d="M466 51v14M534 51v14"/><g class="btn" data-act="lwt-"><title data-t="Lower the leaving water target"></title><path class="half" d="M451 45h15v26h-15a13 13 0 0 1 0 -26z"/><path class="sym" d="M448 58h8"/></g><g class="btn" data-act="lwt+"><title data-t="Raise the leaving water target"></title><path class="half" d="M534 45h15a13 13 0 0 1 0 26h-15z"/><path class="sym" d="M544 58h8M548 54v8"/></g></g>
<g class="click" id="gLwSp" data-key="lwSp"><text class="ts sz" x="500" y="62" text-anchor="middle" id="sLwSp"></text></g>
<text class="ts eff" x="500" y="82" text-anchor="middle" id="sLwtEff"><title id="tLwtEff"></title><tspan id="vLwtEff"></tspan></text>
<g id="gDhwSet" class="step click" data-key="dhwSet"><rect x="603" y="155" width="124" height="26" rx="13"/><path class="sep" d="M631 161v14M699 161v14"/><g class="btn" data-act="dhw-"><title data-t="Lower the hot water target"></title><path class="half" d="M616 155h15v26h-15a13 13 0 0 1 0 -26z"/><path class="sym" d="M613 168h8"/></g><g class="btn" data-act="dhw+"><title data-t="Raise the hot water target"></title><path class="half" d="M699 155h15a13 13 0 0 1 0 26h-15z"/><path class="sym" d="M709 168h8M713 164v8"/></g></g>
<g class="click dhw" data-key="tank"><text class="tl" x="665" y="104" text-anchor="middle" data-t="Hot water"></text>
<text class="tb" x="665" y="148" text-anchor="middle" id="sTank"></text>
<g class="click" id="gDhwSp" data-key="dhwSp"><text class="ts" x="665" y="172" text-anchor="middle" id="sDhwSp"></text></g></g>
<text class="ts eff" x="665" y="192" text-anchor="middle" id="sDhwEff"><title id="tDhwEff"></title><tspan id="vDhwEff"></tspan></text>
<g class="click room sz" data-key="room"><text class="tl" x="685" y="390" text-anchor="middle" id="lRoom"></text>
<text class="tb" x="685" y="432" text-anchor="middle" id="sRoom"></text>
<text class="ts" x="685" y="456" text-anchor="middle" id="sRtSp"></text></g>
<text class="tl bz" x="718" y="392" text-anchor="middle" data-t="Direct zone"></text>
<text class="ts bz" x="718" y="414" text-anchor="middle" id="sZoneDir"></text>
<text class="tl bz" x="738" y="474" text-anchor="middle" data-t="Mixed zone"></text>
<g class="click room bz" data-key="room"><text class="tb" x="738" y="507" text-anchor="middle" id="sRoomB" style="font-size:30px"></text>
<text class="ts" x="738" y="528" text-anchor="middle" id="sRtSpB"></text></g>
<rect x="24" y="488" width="136" height="7" rx="3.5" fill="url(#lg)"/>
<text class="ts" x="24" y="512">15°</text><text class="ts" x="92" y="512" text-anchor="middle">35°</text><text class="ts" x="160" y="512" text-anchor="end">55°</text>
<text class="tl" x="24" y="478" data-t="Water temperature"></text>
</svg>`;

class EspalthermaCard extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._root) this._build();
    this._paint();
  }

  _build() {
    this._root = this.attachShadow({mode: "open"});
    this._root.innerHTML = `<style>${STYLE}</style><ha-card${this._config.title ? ` header="${this._config.title}"` : ""}><a class="lnk" id="lnk" target="_blank" rel="noopener" hidden>ESPAltherma ↗</a><a class="lnk dev" id="lnkDev" hidden></a><div class="wrap">${SVG}</div><div class="today" id="today"></div></ha-card>`;
    const q = s => this._root.querySelector(s);
    q("#tags").innerHTML = TAGS.map(g => `<g class="tag" data-key="${g[1]}" transform="translate(${g[2]},${g[3]})"><rect width="${g[4]}" height="46" rx="14"/><text class="tl" x="12" y="18" style="font-size:11.5px" data-t="${g[0]}"></text><text class="tv" x="12" y="38" id="g_${g[1]}"></text></g>`).join("");
    this._root.querySelectorAll(".pipe").forEach(p => { const c = p.cloneNode(); c.removeAttribute("id"); c.setAttribute("class", "fl"); p.after(c); });
    // A tap on a reading opens its history; the hot water buttons change the target
    this._root.addEventListener("click", ev => {
      const path = ev.composedPath();
      const b = path.find(n => n.dataset && n.dataset.act);
      if (b) { this._nudge(b.dataset.act.slice(0, 3) + "Set", b.dataset.act.endsWith("+") ? 1 : -1); return; }
      if (path.some(n => n.classList && n.classList.contains("flip"))) {
        const top = !q("ha-card").classList.contains("stats-top");
        try { localStorage.setItem("espaltherma-card-stats", top ? "top" : "bottom"); } catch (e) {}
        this._todayHtml = null;
        this._paint();
        return;
      }
      const g = path.find(n => n.dataset && n.dataset.key);
      if (!g) return;
      const k = g.dataset.key;
      const id = (k === "room" && this._climate) ? this._climate : this._ent && this._ent[k];
      if (id) this.dispatchEvent(new CustomEvent("hass-more-info", {bubbles: true, composed: true, detail: {entityId: id}}));
    });
  }

  // One step warmer or colder on a target (key "dhwSet" or "lwtSet"). The heat pump takes a few seconds to
  // confirm, so the asked value is shown meanwhile, and another tap starts from it.
  _nudge(key, dir) {
    const hass = this._hass, id = this._ent && this._ent[key], s = id && hass.states[id];
    if (!s) return;
    const asked = this._asked || (this._asked = {}), at = this._askedAt || (this._askedAt = {});
    const a = s.attributes, step = parseFloat(a.step) || 1;
    const from = asked[key] != null ? asked[key] : parseFloat(s.state);
    if (isNaN(from)) return;
    let v = from + dir * step;
    if (a.min != null) v = Math.max(parseFloat(a.min), v);
    if (a.max != null) v = Math.min(parseFloat(a.max), v);
    if (v === from) return;
    asked[key] = v;
    at[key] = Date.now();
    hass.callService("number", "set_value", {entity_id: id, value: v});
    this._paint();
    clearTimeout(this._askedTimer);
    this._askedTimer = setTimeout(() => this._paint(), 31000); // drops the asked values if nothing comes back
  }

  // The target to show for a settable entity: the asked value until the heat pump reports it back
  _shown(key, s) {
    const v = s ? parseFloat(s.state) : NaN;
    const asked = this._asked || {}, at = this._askedAt || {};
    if (asked[key] != null && (v === asked[key] || Date.now() - at[key] > 30000)) asked[key] = null;
    return asked[key] != null ? asked[key] : v;
  }

  // The effective target line under a target: what the thermostat really aims for, explained on hover
  _effective(key, s, idEff, idVal, idTip) {
    const hass = this._hass, q = x => this._root.querySelector(x), a = s && s.attributes;
    const eff = a && a.effective != null ? parseFloat(a.effective) : NaN;
    q(idEff).classList.toggle("on", !isNaN(eff) && eff >= 0);
    if (isNaN(eff) || eff < 0) return;
    const ceiling = a.ceiling != null ? parseFloat(a.ceiling) : -1, target = parseFloat(s.state);
    const capped = ceiling >= 0 && eff < target && eff === ceiling;
    q(idVal).textContent = tr(hass, "Aims for {n} °C", {n: eff});
    q(idTip).textContent = key === "dhwSet"
      ? (capped ? tr(hass, "What the thermostat really aims for: at this outdoor temperature the heat pump reaches {n} °C on its own, the rest would need the booster heater.", {n: ceiling})
                : tr(hass, "What the thermostat really aims for, after the limits of the unit."))
      : tr(hass, "What the heat pump follows right now: the target, plus the shift and the room modulation set on the unit.");
  }

  _paint() {
    const hass = this._hass, root = this._root, q = s => root.querySelector(s);
    const ent = this._ent = findEntities(hass, this._config);
    for (const k of ["power", "energy"]) if (this._config[k]) ent[k] = this._config[k]; // the meters: a tap opens them too
    this._climate = this._config.climate || defaultClimate(hass);
    const dark = !!(hass.themes && hass.themes.darkMode);
    this.toggleAttribute("dark", dark);
    root.querySelectorAll("#lg stop").forEach((s, i) => s.setAttribute("stop-color", SCALE[dark ? "dark" : "light"][i]));
    root.querySelectorAll("[data-t]").forEach(n => { n.textContent = tr(hass, n.dataset.t); });
    const st = k => ent[k] && hass.states[ent[k]];
    const n = k => { const s = st(k); const v = s ? parseFloat(s.state) : NaN; return isNaN(v) ? null : v; };
    // A setpoint of exactly 0 is none: the Altherma 4 keeps its targets in the user interface
    const sp = k => { const v = n(k); return v === 0 ? null : v; };
    // A link to the board's web interface: its address is an attribute of the readings sensor
    // (the AlthermaSensors entity, whatever its id: the one with ESPAltherma's IP and WifiRSSI attributes)
    const withIp = Object.values(hass.states).find(s => s.attributes && s.attributes.IP && s.attributes.WifiRSSI !== undefined);
    const ip = withIp && withIp.attributes.IP, lnk = q("#lnk");
    lnk.hidden = !ip;
    if (ip) { lnk.href = "http://" + ip + "/"; lnk.title = tr(hass, "Open the web interface"); }
    // A newer firmware on the ESPAltherma site (the board's update entity, from its daily check): said in that link
    const up = st("fwUpdate"), upOn = !!up && up.state === "on";
    lnk.textContent = upOn ? tr(hass, "Update {v} available", {v: up.attributes.latest_version}) + " ↗" : "ESPAltherma ↗";
    if (upOn && !ip) { lnk.hidden = false; lnk.href = "https://github.com/raomin/ESPAltherma/releases"; }
    // Every entity of the board, on its device page in Home Assistant: the device comes from the frontend's entity
    // registry (any entity found here belongs to it), the settings pages are for admins, the navigation stays in the app
    const dev = q("#lnkDev"), reg = hass.entities || {};
    const withDev = Object.values(ent).find(id => id && reg[id] && reg[id].device_id), devId = withDev && reg[withDev].device_id;
    dev.hidden = !(devId && hass.user && hass.user.is_admin);
    if (!dev.hidden) {
      dev.href = "/config/devices/device/" + devId;
      dev.textContent = tr(hass, "All entities") + " ↗";
      dev.title = tr(hass, "Every entity of this board in Home Assistant");
      dev.onclick = e => { e.preventDefault(); history.pushState(null, "", dev.getAttribute("href")); window.dispatchEvent(new CustomEvent("location-changed", {bubbles: true, composed: true})); };
    }
    // On: a binary sensor's "on", or a sensor that counts it as a number (1 for the HT's valve and pump; any entity
    // given in the configuration may be one)
    const on = k => { const s = st(k); return s ? s.state === "on" || parseFloat(s.state) > 0 : null; };
    const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
    const deg = v => (v == null ? "—" : f1(v) + "°");
    const tx = (id, s) => { q("#" + id).textContent = s; };
    const clim = this._climate && hass.states[this._climate];
    // No backup heater (EDLA...W1/V3 monoblocs): its outlet sensor (R2T) reads exactly 0, the leaving water is the heat exchanger's (R1T)
    const noBuh = n("lw2") === 0 && n("lw1") != null, nv = k => (k === "lw2" && noBuh ? n("lw1") : n(k));
    for (const [, k] of TAGS) { const v = nv(k); tx("g_" + k, k === "flow" ? (v == null ? "—" : f1(Math.max(0, v)) + " l/min") : deg(v)); }
    // A tank below 0 °C is no tank sensor (an open input reads about -37): the unit has no hot water tank
    const noTank = n("tank") != null && n("tank") < 0;
    const lw = nv("lw2") != null ? nv("lw2") : n("lw1"), ret = n("inlet"), tank = noTank ? null : n("tank");
    const mid = (a, b) => (a != null && b != null ? (a + b) / 2 : a);
    // Two zones (a direct one and a mixed one with its valve, pump and R7T) once the mixed water temperature reads
    // something: single-zone units answer 0 there
    // The mixed zone's water is the bizone kit's sensor where the kit is fitted (the ECH2O units have no other). Not
    // the ECH2O's "[HPSU] Mixed leaving water temperature after the tank R7T": every ECH2O has it, the supply after the tank
    const mixedKit = n("mixedKit"), mixed = mixedKit != null && mixedKit !== 0 ? mixedKit : ent.hpsu ? null : n("mixed"), two = mixed != null && mixed !== 0;
    q("svg").classList.toggle("bizone", two);
    // No hot water tank, no room thermostat: none of their entities (once the heat pump's are there)
    const has = k => !!st(k), unit = ["lw1", "lw2", "inlet", "out"].some(has);
    q("svg").classList.toggle("nodhw", unit && !has("tankValve") && (!["tank", "dhwSp", "v3", "dhwSet"].some(has) || noTank && on("v3") !== true && !has("dhwSet")));
    q("svg").classList.toggle("noroom", unit && !clim && !["room", "rtSp"].some(has));
    [["pSup", lw], ["pJoin", lw], ["pDhw", lw], ["pCoil", mid(lw, tank)], ["pDhwR", ret], ["pSpace", lw], ["pLoop", mid(two ? mixed : lw, ret)], ["pRet", ret],
     ["pTrunk", lw], ["pDirect", lw], ["pDirectR", ret], ["pMixed", mixed], ["pLoopM", mid(mixed, ret)], ["pMixedR", ret], ["pBypass", ret]]
      .forEach(([id, v]) => { q("#" + id).style.stroke = tcol(v, dark); });
    q("#gDirect").classList.toggle("zoff", on("addPump") === false); q("#gMixed").classList.toggle("zoff", on("mainPump") === false);
    q("#tankFill").style.fill = tcol(tank, dark);
    // the Altherma HT reports its compressor as an inverter frequency in Hz
    const v3 = on("v3"), flow = n("flow"), pump = on("pump") || (on("pump") == null && two && on("addPump")) || (flow || 0) > 0.5, inv = n("inv") != null ? n("inv") : n("invHz");
    const invU = n("inv") == null && n("invHz") != null ? "Hz" : "rps";
    const svg = q("svg");
    const usePosition = !!ent.tankValve;
    const raw = st("tankValve")?.state?.trim();
    const position = raw ? Number(raw.replace(",", ".")) : NaN;
    const valid = Number.isFinite(position) && position >= 0 && position <= 100;
    const toTank = usePosition ? valid && position > 0 : !!v3;
    const toHouse = usePosition ? valid && position < 100 : !v3;
    q("#gDhw").classList.toggle("act", toTank);
    q("#gSp").classList.toggle("act", toHouse);
    q("#vR").classList.toggle("shut", usePosition ? valid && !toTank : !v3);
    q("#vB").classList.toggle("shut", usePosition ? valid && !toHouse : !!v3);
    svg.classList.toggle("flowing", !!pump); svg.classList.toggle("comp", inv > 0); svg.classList.toggle("fanon", inv > 0);
    // The backup heater is on with either of its steps: some units switch the second one alone (ESPAltherma #726).
    // A tap opens the step that is on, the first one when none is.
    svg.classList.toggle("buhon", !!(on("buh") || on("buh2")));
    q("#gBuh").dataset.key = !on("buh") && (on("buh2") || on("buh") == null) ? "buh2" : "buh";
    tx("sInv", inv == null ? "" : inv > 0 ? inv + " " + invU : tr(hass, "Resting"));
    // measured once displayed: a text not on screen yet has no width
    requestAnimationFrame(() => { fit(q("#lComp"), 70); fit(q("#sInv"), 70); });
    tx("sV3", usePosition ? (valid ? position + " %" : "—") : v3 == null ? "" : v3 ? tr(hass, "to the hot water") : tr(hass, "to the house"));
    tx("sPump", on("pump") == null && flow == null ? "" : pump ? tr(hass, "Pump on") : tr(hass, "Pump off"));
    // exactly 0: no pressure sensor on the unit. A Hybrid then has its boiler's, and a tap on the gauge opens that one
    const barKey = !n("bar") && n("boilerBar") ? "boilerBar" : "bar", bar = n(barKey) || null;
    q("#gGauge").dataset.key = barKey;
    tx("sBar", bar == null ? "" : f1(bar) + " bar");
    const a = (-135 + (bar || 0) / 4 * 270) * Math.PI / 180;
    q("#needle").setAttribute("d", `M500 492L${(500 + 11 * Math.sin(a)).toFixed(1)} ${(492 - 11 * Math.cos(a)).toFixed(1)}`);
    tx("sTank", deg(tank));
    // On an ECH2O the Daikin board's room temperature and target read a constant 20: the RoCon has the real ones
    const ownRoom = !!ent.hpsu && n("room") === 20 && (sp("rtSp") == null || sp("rtSp") === 20);
    const room = clim && clim.attributes.current_temperature != null ? parseFloat(clim.attributes.current_temperature) : ownRoom ? null : n("room");
    const target = clim && clim.state !== "off" && clim.attributes.temperature != null ? parseFloat(clim.attributes.temperature) : ownRoom ? null : sp("rtSp");
    tx("sRoom", deg(room)); tx("sRoomB", deg(room));
    // The house is named after the entity its temperature comes from, as Home Assistant names it: the thermostat
    // may hang in a hallway. Renaming the entity there renames it here.
    const roomName = entityName(hass, clim ? this._climate : ent.room) || tr(hass, "Indoor");
    tx("lRoom", roomName.length > 30 ? roomName.slice(0, 29).trim() + "…" : roomName);
    requestAnimationFrame(() => fit(q("#lRoom"), 160));
    const target_ = v => tr(hass, "Target {n}°", {n: Math.round(v * 10) / 10});
    const roomTarget = target != null ? target_(target) : clim && clim.state === "off" ? (hass.formatEntityState ? hass.formatEntityState(clim) : "off") : "";
    tx("sRtSp", roomTarget); tx("sRtSpB", roomTarget);
    // two zones: the direct one upstairs with its water target, the mixed one downstairs with the room
    tx("sZoneDir", sp("lwSpAdd") != null ? target_(sp("lwSpAdd")) : "");
    // Hot water target: the entity that sets it when there is one, otherwise the reading. The buttons appear
    // only when the heat pump accepts a target (ESPAltherma's experimental option).
    const set = st("dhwSet"), dhwShown = this._shown("dhwSet", set);
    q("svg").classList.toggle("cansetdhw", !!set && !isNaN(parseFloat(set.state)));
    q("#gDhwSp").dataset.key = set ? "dhwSet" : "dhwSp"; // a tap on the target opens the number entity, else the setpoint sensor
    const dhwSp = !isNaN(dhwShown) ? dhwShown : sp("dhwSp");
    tx("sDhwSp", dhwSp != null && !isNaN(dhwSp) ? target_(dhwSp) : "");
    this._effective("dhwSet", set, "#sDhwEff", "#vDhwEff", "#tDhwEff");
    if (set) requestAnimationFrame(() => fit(q("#sDhwSp"), 76)); // keeps the text between the two buttons
    // The leaving water target: with two zones, the direct one's (the mixed zone has its own, shown at the valve).
    // On one zone it can be set the same way as the hot water target (the main zone's curve).
    const lwtSet = two ? null : st("lwtSet"), lwtShown = this._shown("lwtSet", lwtSet);
    q("svg").classList.toggle("cansetlwt", !!lwtSet && !isNaN(parseFloat(lwtSet.state)));
    q("#gLwSp").dataset.key = lwtSet ? "lwtSet" : "lwSp";
    const lwSpK = two && sp("lwSpAdd") != null ? "lwSpAdd" : "lwSp";
    const lwSp = !isNaN(lwtShown) ? lwtShown : sp(lwSpK);
    tx("sLwSp", lwSp != null && !isNaN(lwSp) ? target_(lwSp) : "");
    this._effective("lwtSet", lwtSet, "#sLwtEff", "#vLwtEff", "#tLwtEff");
    if (lwtSet) requestAnimationFrame(() => fit(q("#sLwSp"), 64));
    tx("sMixed", deg(mixed)); tx("sLwSpMix", sp("lwSp") != null ? target_(sp("lwSp")) : "");
    this._paintToday(hass, n, q);
  }

  // The day's energy and cycle figures, when ESPAltherma computes them (option stats: false hides them)
  _paintToday(hass, n, q) {
    const box = q("#today"), has = k => !!(this._ent[k] && hass.states[this._ent[k]]);
    const show = this._config.stats !== false && ["cop", "heatHeat", "starts"].some(has);
    box.classList.toggle("on", show);
    if (!show) return;
    // above or below the drawing: the arrow's choice, kept by the browser, else the option (stats: top)
    let pos = null;
    try { pos = localStorage.getItem("espaltherma-card-stats"); } catch (e) {}
    const top = pos ? pos === "top" : this._config.stats === "top";
    q("ha-card").classList.toggle("stats-top", top);
    const f = (v, d) => (v == null ? "—" : v.toFixed(d));
    const kwh = v => (v == null ? "0" : f(v, v < 10 ? 1 : 0));
    const mins = m => (m >= 60 ? tr(hass, "{h} h {m} min", {h: Math.floor(m / 60), m: Math.round(m % 60)}) : tr(hass, "{m} min", {m: Math.round(m)}));
    const fig = (key, k, v, unit, s) => `<div data-key="${key}"><div class="k">${k}</div><div class="v">${v}${unit ? `<small>${unit}</small>` : ""}</div><div class="s">${s}</div></div>`;
    // A power meter of your own (option power: an entity in W or kW): the live COP from it instead of the estimate.
    // The day's figures stay the board's: the meter's energy is Home Assistant's business.
    const meter = this._config.power && hass.states[this._config.power], meterV = meter ? parseFloat(meter.state) : NaN;
    const meterKw = isNaN(meterV) ? null : meterV / (/^kw$/i.test(meter.attributes.unit_of_measurement || "") ? 1 : 1000);
    const heat = n("heatKw"), elec = meterKw != null ? meterKw : n("elecKw");
    const running = heat != null || (n("inv") || 0) >= 3;
    const cop = meterKw != null ? (running && heat != null && elec > 0.1 ? heat / elec : null) : n("cop");
    const now = running ? (heat != null ? tr(hass, "{heat} kW heat for {elec} kW", {heat: f(heat, 1), elec: f(elec, 1)}) + (meterKw != null ? " · " + tr(hass, "from your meter") : "") : "")
      : n("lastPause") > 0 ? tr(hass, "compressor off for {t}", {t: mins(n("lastPause"))}) : tr(hass, "compressor off");
    let h = fig("cop", tr(hass, "COP now"), cop != null ? f(cop, 2) : running ? "…" : "—", "", now);
    for (const [c, hk, ek, name] of [["copHeat", "heatHeat", "elecHeat", tr(hass, "Heating today")], ["copDhw", "heatDhw", "elecDhw", tr(hass, "Hot water today")]])
      if (has(hk)) h += fig(c, name, n(c) != null ? f(n(c), 2) : "—", n(c) != null ? "COP" : "",
        tr(hass, "{heat} kWh heat · {elec} kWh electricity", {heat: kwh(n(hk)), elec: kwh(n(ek))}));
    // An energy meter of your own (option energy: a counter in kWh): the day's COP from what it counted since
    // midnight, against the heat ESPAltherma measured; the count comes from Home Assistant's statistics
    if (this._config.energy && has("heatHeat")) {
      const m = this._meterToday(hass), heat = ["heatHeat", "heatDhw", "heatCool"].reduce((a, k) => a + (n(k) || 0), 0);
      const elec = m && m.ok ? m.kwh + this._meterTail(hass, m) : null, cop = elec > 0.1 && heat > 0 ? heat / elec : null;
      h += fig("energy", tr(hass, "Today from your meter"), !m ? "…" : cop != null ? f(cop, 2) : "—", cop != null ? "COP" : "",
        !m ? "" : !m.ok ? tr(hass, "no statistics for this entity yet") : tr(hass, "{heat} kWh heat · {elec} kWh electricity", {heat: kwh(heat), elec: kwh(elec)}));
    }
    if (has("starts")) h += fig("starts", tr(hass, "Compressor starts"), f(n("starts"), 0), "",
      tr(hass, "{n} in the last hour · running {t} today", {n: f(n("startsHour"), 0), t: mins(n("runMin") || 0)}));
    if (has("lastRun")) h += fig("lastRun", tr(hass, "Last cycle"), n("lastRun") > 0 ? mins(n("lastRun")) : "—", "",
      n("lastPause") > 0 ? tr(hass, "then {t} off", {t: mins(n("lastPause"))}) : "");
    if (n("defrosts") > 0) h += fig("defrosts", tr(hass, "Defrosts"), f(n("defrosts"), 0), "", "");
    // The unit's own counters since its installation, where the hydro board gives them: the heat produced (the
    // interface's energy data), the compressor hours of all modes, the pump hours and the starts
    if (has("meterHeat")) {
      const hours = ["hoursHeat", "hoursCool", "hoursDhw"].reduce((a, k) => a + (n(k) || 0), 0), parts = [];
      if (has("hoursHeat")) parts.push(tr(hass, "compressor {h} h", {h: f(hours, 0)}));
      if (has("hoursPump")) parts.push(tr(hass, "pump {h} h", {h: f(n("hoursPump"), 0)}));
      if (has("startsTotal")) parts.push(tr(hass, "{n} starts", {n: f(n("startsTotal"), 0)}));
      h += fig("meterHeat", tr(hass, "Since installation"), f(n("meterHeat"), 0), "kWh", parts.join(" · "));
    }
    h += `<button class="flip" type="button" title="${tr(hass, top ? "Show below the drawing" : "Show above the drawing")}"><svg viewBox="0 0 24 24"><path d="${top ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6"}"/></svg></button>`;
    if (h !== this._todayHtml) { box.innerHTML = h; this._todayHtml = h; }
  }

  // What the energy meter counted today: the sum of the 5-minute changes Home Assistant's statistics hold since
  // midnight (its time zone), in kWh whatever the counter's unit, fetched again every 5 minutes or on a new day.
  // Null while the first fetch runs; the last answer stays while a refresh runs
  _meterToday(hass) {
    const id = this._config.energy, m = this._meter;
    const midnight = midnightIn(hass.config && hass.config.time_zone).getTime();
    const stale = !m || m.id !== id || m.midnight !== midnight || Date.now() - m.at > 300000;
    if (stale && !this._meterPending) {
      this._meterPending = true;
      const call = hass.callWS ? hass.callWS({type: "recorder/statistics_during_period", start_time: new Date(midnight).toISOString(),
        statistic_ids: [id], period: "5minute", types: ["change", "state"], units: {energy: "kWh"}}) : Promise.reject(new Error("no connection"));
      call.then(r => {
        const rows = (r && r[id]) || [], last = rows.length ? rows[rows.length - 1] : null;
        this._meter = {id, midnight, at: Date.now(), ok: rows.length > 0, kwh: rows.reduce((a, x) => a + (x.change || 0), 0),
          lastState: last && last.state != null ? last.state : null};
      }).catch(() => { this._meter = {id, midnight, at: Date.now(), ok: false}; })
        .then(() => { this._meterPending = false; this._todayHtml = null; if (this._hass) this._paint(); });
    }
    return m && m.id === id && m.midnight === midnight ? m : null;
  }

  // The meter's movement since its last statistics bucket (up to 5 minutes): the live reading minus the bucket's
  // last state, so the figure does not wait for the next bucket
  _meterTail(hass, m) {
    const s = hass.states[this._config.energy], v = s ? parseFloat(s.state) : NaN;
    if (m.lastState == null || isNaN(v)) return 0;
    const u = (s.attributes.unit_of_measurement || "kWh").toLowerCase(), d = v * (u === "wh" ? 0.001 : u === "mwh" ? 1000 : 1) - m.lastState;
    return d >= 0 && d < 100 ? d : 0; // a counter that reset waits for its next bucket
  }

  getCardSize() { return 7; }
  getGridOptions() { return {columns: "full", min_columns: 6}; }
  static getStubConfig() { return {}; }
  static getConfigElement() { return document.createElement("espaltherma-card-editor"); }
}

// Dashboard strategy: the drawing, the thermostat, the key values and their history
class EspalthermaStrategy {
  static async generate(config, hass) {
    const ent = findEntities(hass, config);
    const climate = (config && config.climate) || defaultClimate(hass);
    const has = k => ent[k] && hass.states[ent[k]];
    // Short names: the entities' own start with the device name, which hides what they are
    const name = {out: tr(hass, "Outside"), tank: tr(hass, "Hot water"), inv: tr(hass, "Compressor"), flow: tr(hass, "Flow"),
      bar: tr(hass, "Water pressure"), mode: tr(hass, "Mode"), err: tr(hass, "Error"), lw2: tr(hass, "Leaving"),
      lw1: tr(hass, "Heat pump out"), inlet: tr(hass, "Return"), amp: tr(hass, "Current"), mixed: tr(hass, "Mixed water"),
      iuErr: tr(hass, "Indoor unit error")};
    // Both units' errors (ESPAltherma tells them apart since #617): one tile each, named after their unit
    if (has("err") && has("iuErr")) name.err = tr(hass, "Outdoor unit error");
    // A Hybrid's water pressure is its gas boiler's: the unit's own value reads 0 there
    if (has("boilerBar") && !(parseFloat(has("bar") && hass.states[ent.bar].state) > 0)) ent.bar = ent.boilerBar;
    const tiles = ["out", "tank", "inv", "flow", "bar", "mode", "err", "iuErr"].filter(has)
      .map(k => ({type: "tile", entity: ent[k], name: name[k], grid_options: {columns: 6}}));
    // The targets, with their own buttons, when the heat pump accepts them
    if (has("lwtSet"))
      tiles.unshift({type: "tile", entity: ent.lwtSet, name: tr(hass, "Leaving water target"),
        features: [{type: "numeric-input", style: "buttons"}], grid_options: {columns: 12}});
    if (has("dhwSet"))
      tiles.unshift({type: "tile", entity: ent.dhwSet, name: tr(hass, "Hot water target"),
        features: [{type: "numeric-input", style: "buttons"}], grid_options: {columns: 12}});
    // The figures ESPAltherma computes: the COP and the powers of the moment, the day's energies per mode
    Object.assign(name, {cop: tr(hass, "COP now"), heatKw: tr(hass, "Heat output"), elecKw: tr(hass, "Electrical input"), starts: tr(hass, "Starts today"),
      heatHeat: tr(hass, "Heat, heating"), elecHeat: tr(hass, "Electricity, heating"), heatDhw: tr(hass, "Heat, hot water"), elecDhw: tr(hass, "Electricity, hot water")});
    tiles.push(...["cop", "heatKw", "elecKw", "starts"].filter(has).map(k => ({type: "tile", entity: ent[k], name: name[k], grid_options: {columns: 6}})));
    // The unit's own lifetime counters, where the hydro board gives them
    Object.assign(name, {meterHeat: tr(hass, "Heat since installation"), hoursPump: tr(hass, "Pump hours"), startsTotal: tr(hass, "Compressor starts")});
    tiles.push(...["meterHeat", "hoursPump", "startsTotal"].filter(has).map(k => ({type: "tile", entity: ent[k], name: name[k], grid_options: {columns: 6}})));
    const line = k => ({entity: ent[k], name: name[k]});
    const water = ["lw2", "lw1", "mixed", "inlet", "tank", "out"].filter(has).map(line);
    const meters = {}; // the user's meters, passed on to the card
    for (const k of ["power", "energy"]) if (config && config[k]) meters[k] = config[k];
    const sections = [
      {type: "grid", column_span: 3, cards: [{type: "custom:espaltherma-card", climate, ...meters, grid_options: {columns: "full"}}]},
      {type: "grid", cards: [
        ...(climate ? [{type: "thermostat", entity: climate, grid_options: {columns: "full"}}] : []),
        ...tiles,
      ]},
    ];
    const history = [];
    if (water.length) history.push({type: "history-graph", title: tr(hass, "Water temperature"), hours_to_show: 24, entities: water, grid_options: {columns: "full"}});
    if (has("inv")) history.push({type: "history-graph", title: tr(hass, "Compressor"), hours_to_show: 24, entities: ["inv", "amp"].filter(has).map(line), grid_options: {columns: "full"}});
    if (has("cop")) history.push({type: "history-graph", title: "COP", hours_to_show: 24, entities: ["cop", "copHeat", "copDhw"].filter(has).map(line), grid_options: {columns: "full"}});
    // the day's energies, as the long-term statistics keep them: one bar a day, two weeks
    const energy = ["heatHeat", "elecHeat", "heatDhw", "elecDhw"].filter(has).map(line);
    if (energy.length) history.push({type: "statistics-graph", title: tr(hass, "Energy today"), chart_type: "bar", period: "day", days_to_show: 14, stat_types: ["change"], entities: energy, grid_options: {columns: "full"}});
    if (history.length) sections.push({type: "grid", column_span: 2, cards: history});
    return {title: "ESPAltherma", views: [{title: "ESPAltherma", path: "espaltherma", icon: "mdi:heat-pump", type: "sections", max_columns: 4, sections}]};
  }
}

// The visual editor of the card: Home Assistant's form, with entity pickers for the meters and the thermostat
const EDITOR_FIELDS = ["power", "energy", "climate", "stats", "title", "prefix"];
const EDITOR_LABELS = {power: "Power meter for the live COP (W or kW)", energy: "Energy meter for the day's COP (kWh)", climate: "Thermostat", stats: "Day's figures", title: "Title",
  prefix: "Entity id prefix (a board on another base topic)"};
class EspalthermaCardEditor extends HTMLElement {
  setConfig(config) { this._config = config || {}; this._render(); }
  set hass(hass) { this._hass = hass; this._render(); }
  _render() {
    const hass = this._hass;
    if (!hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", e => {
        e.stopPropagation();
        const v = e.detail.value || {}, config = {...this._config};
        for (const k of EDITOR_FIELDS) {
          if (v[k] === undefined || v[k] === null || v[k] === "") delete config[k]; else config[k] = v[k];
        }
        if (config.stats === "hidden") config.stats = false; else if (config.stats === "bottom") delete config.stats;
        this._config = config;
        this.dispatchEvent(new CustomEvent("config-changed", {detail: {config}, bubbles: true, composed: true}));
      });
      this.appendChild(this._form);
    }
    const stats = [["bottom", "Show below the drawing"], ["top", "Show above the drawing"], ["hidden", "Hidden"]];
    this._form.hass = hass;
    this._form.data = {...this._config, stats: this._config.stats === false ? "hidden" : this._config.stats || "bottom"};
    this._form.schema = [
      {name: "power", selector: {entity: {domain: "sensor", device_class: "power"}}},
      {name: "energy", selector: {entity: {domain: "sensor", device_class: "energy"}}},
      {name: "climate", selector: {entity: {domain: "climate"}}},
      {name: "stats", selector: {select: {mode: "dropdown", options: stats.map(([value, label]) => ({value, label: tr(hass, label)}))}}},
      {name: "title", selector: {text: {}}},
      {name: "prefix", selector: {text: {}}},
    ];
    this._form.computeLabel = s => tr(hass, EDITOR_LABELS[s.name] || s.name);
  }
}

if (!customElements.get("espaltherma-card")) customElements.define("espaltherma-card", EspalthermaCard);
if (!customElements.get("espaltherma-card-editor")) customElements.define("espaltherma-card-editor", EspalthermaCardEditor);
if (!customElements.get("ll-strategy-dashboard-espaltherma")) customElements.define("ll-strategy-dashboard-espaltherma", class extends HTMLElement {
  static async generate(config, hass) { return EspalthermaStrategy.generate(config, hass); }
});
window.customCards = window.customCards || [];
if (!window.customCards.some(c => c.type === "espaltherma-card"))
  window.customCards.push({type: "espaltherma-card", name: "ESPAltherma", description: "Live drawing of the heat pump installation read by ESPAltherma", preview: false});
console.info("%c ESPALTHERMA-CARD %c " + VERSION + " ", "color:#fff;background:#0466c8;font-weight:700", "color:#0466c8");
