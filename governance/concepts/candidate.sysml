package MDSEConceptCandidate {
    // Draft: scalar units are review conventions, not quantity typing.
    abstract part def PhysicalObject {
        attribute mass : ScalarValues::Real [0..1]; // review unit: kg
        attribute overallLength : ScalarValues::Real [0..1]; // review unit: mm
        attribute overallWidth : ScalarValues::Real [0..1]; // review unit: mm
        attribute overallHeight : ScalarValues::Real [0..1]; // review unit: mm
        attribute operatingTemperatureMin : ScalarValues::Real [0..1]; // review unit: degC
        attribute operatingTemperatureMax : ScalarValues::Real [0..1]; // review unit: degC
    }
    abstract part def Product :> PhysicalObject {
    }
    abstract part def Charger :> Product {
        attribute ratedOutputPower : ScalarValues::Real [0..1]; // review unit: W
        attribute ratedOutputVoltage : ScalarValues::Real [0..1]; // review unit: V
        attribute ratedOutputCurrent : ScalarValues::Real [0..1]; // review unit: A
        action chargeBattery [0..1];
    }
    abstract part def BatteryMonitor :> Product {
        attribute measurementVoltageMax : ScalarValues::Real [0..1]; // review unit: V
        attribute measurementCurrentMax : ScalarValues::Real [0..1]; // review unit: A
        action monitorBattery [0..1];
    }
    abstract part def Module :> PhysicalObject {
    }
    abstract part def ElectronicControlUnit :> Module {
        attribute supplyVoltageMin : ScalarValues::Real [0..1]; // review unit: V
        attribute supplyVoltageMax : ScalarValues::Real [0..1]; // review unit: V
        action executeControl [0..1];
    }
    abstract part def PrintedCircuitBoardAssembly :> Module {
        attribute boardThickness : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def ElectricalModule :> Module {
        attribute ratedPower : ScalarValues::Real [0..1]; // review unit: W
    }
    abstract part def MechanicalModule :> Module {
    }
    abstract part def CableModule :> Module {
    }
    abstract part def Assembly :> PhysicalObject {
    }
    abstract part def ElectricalAssembly :> Assembly {
    }
    abstract part def MechanicalAssembly :> Assembly {
    }
    abstract part def CableAssembly :> Assembly {
        attribute cableLength : ScalarValues::Real [0..1]; // review unit: mm
        attribute ratedVoltage : ScalarValues::Real [0..1]; // review unit: V
        attribute ratedCurrent : ScalarValues::Real [0..1]; // review unit: A
    }
    abstract part def HMIAssembly :> Assembly {
    }
    abstract part def Component :> PhysicalObject {
    }
    abstract part def ElectronicComponent :> Component {
        attribute packageDesignation : ScalarValues::String [0..1];
        attribute mountingStyle : ScalarValues::String [0..1];
    }
    abstract part def PassiveComponent :> ElectronicComponent {
    }
    abstract part def Resistor :> PassiveComponent {
        attribute nominalResistance : ScalarValues::Real [0..1]; // review unit: ohm
        attribute resistanceTolerance : ScalarValues::Real [0..1]; // review unit: %
        attribute ratedPower : ScalarValues::Real [0..1]; // review unit: W
        action provideResistance [0..1];
        attribute resistiveTechnology : ScalarValues::String [0..1];
    }
    abstract part def Capacitor :> PassiveComponent {
        attribute nominalCapacitance : ScalarValues::Real [0..1]; // review unit: F
        attribute capacitanceTolerance : ScalarValues::Real [0..1]; // review unit: %
        attribute ratedVoltage : ScalarValues::Real [0..1]; // review unit: V
        action storeElectricCharge [0..1];
        attribute dielectricType : ScalarValues::String [0..1];
        attribute polarityDesignation : ScalarValues::String [0..1];
    }
    abstract part def MagneticComponent :> ElectronicComponent {
    }
    abstract part def Inductor :> PassiveComponent, MagneticComponent {
        attribute nominalInductance : ScalarValues::Real [0..1]; // review unit: H
        attribute inductanceTolerance : ScalarValues::Real [0..1]; // review unit: %
        attribute ratedCurrent : ScalarValues::Real [0..1]; // review unit: A
        action storeMagneticEnergy [0..1];
    }
    abstract part def Thermistor :> Resistor {
        attribute referenceTemperature : ScalarValues::Real [0..1]; // review unit: degC
        attribute temperatureCoefficient : ScalarValues::Real [0..1]; // review unit: 1/K
        attribute temperatureCharacteristic : ScalarValues::String [0..1];
    }
    abstract part def Semiconductor :> ElectronicComponent {
        attribute junctionTemperatureMax : ScalarValues::Real [0..1]; // review unit: degC
    }
    abstract part def Diode :> Semiconductor {
        attribute reverseVoltageMax : ScalarValues::Real [0..1]; // review unit: V
        attribute forwardCurrentMax : ScalarValues::Real [0..1]; // review unit: A
        action conductPreferentially [0..1];
    }
    abstract part def LED :> Diode {
        attribute dominantWavelength : ScalarValues::Real [0..1]; // review unit: nm
        action emitLight [0..1];
    }
    abstract part def Transistor :> Semiconductor {
        attribute ratedBlockingVoltage : ScalarValues::Real [0..1]; // review unit: V
        attribute ratedConductionCurrent : ScalarValues::Real [0..1]; // review unit: A
    }
    abstract part def MOSFET :> Transistor {
        attribute onResistance : ScalarValues::Real [0..1]; // review unit: ohm
    }
    abstract part def IGBT :> Transistor {
        attribute saturationVoltage : ScalarValues::Real [0..1]; // review unit: V
    }
    abstract part def IntegratedCircuit :> Semiconductor {
        attribute supplyVoltageMin : ScalarValues::Real [0..1]; // review unit: V
        attribute supplyVoltageMax : ScalarValues::Real [0..1]; // review unit: V
    }
    abstract part def ElectricalComponent :> Component {
    }
    abstract part def SwitchingDevice :> ElectricalComponent {
        attribute contactVoltageRating : ScalarValues::Real [0..1]; // review unit: V
        attribute contactCurrentRating : ScalarValues::Real [0..1]; // review unit: A
        action switchElectricalPath [0..1];
    }
    abstract part def Relay :> SwitchingDevice {
    }
    abstract part def Contactor :> SwitchingDevice {
    }
    abstract part def OvercurrentProtectionDevice :> ElectricalComponent {
    }
    abstract part def Fuse :> OvercurrentProtectionDevice {
        attribute ratedCurrent : ScalarValues::Real [0..1]; // review unit: A
        attribute ratedVoltage : ScalarValues::Real [0..1]; // review unit: V
        attribute interruptRating : ScalarValues::Real [0..1]; // review unit: A
        action interruptOvercurrent [0..1];
    }
    abstract part def Transformer :> ElectricalComponent {
        attribute ratedApparentPower : ScalarValues::Real [0..1]; // review unit: VA
        attribute primaryVoltage : ScalarValues::Real [0..1]; // review unit: V
        attribute secondaryVoltage : ScalarValues::Real [0..1]; // review unit: V
        action transferElectricalEnergy [0..1];
    }
    abstract part def Battery :> ElectricalComponent {
        attribute nominalVoltage : ScalarValues::Real [0..1]; // review unit: V
        attribute ratedCapacity : ScalarValues::Real [0..1]; // review unit: Ah
        action storeElectricalEnergy [0..1];
    }
    abstract part def MechanicalComponent :> Component {
        attribute materialDesignation : ScalarValues::String [0..1];
        attribute surfaceFinish : ScalarValues::String [0..1];
    }
    abstract part def Fastener :> MechanicalComponent {
    }
    abstract part def Enclosure :> MechanicalComponent {
    }
    abstract part def HeatSink :> MechanicalComponent {
        attribute thermalResistance : ScalarValues::Real [0..1]; // review unit: K/W
        action dissipateHeat [0..1];
    }
    abstract part def Connector :> Component {
        attribute positionCount : ScalarValues::Integer [0..1]; // review unit: count
        attribute ratedVoltage : ScalarValues::Real [0..1]; // review unit: V
        attribute ratedCurrent : ScalarValues::Real [0..1]; // review unit: A
        action establishConnection [0..1];
        attribute matingInterfaceDesignation : ScalarValues::String [0..1];
        attribute keyingDesignation : ScalarValues::String [0..1];
        attribute terminationStyle : ScalarValues::String [0..1];
    }
    abstract part def ConductorProduct :> Component {
        attribute conductorMaterial : ScalarValues::String [0..1];
        attribute insulationMaterial : ScalarValues::String [0..1];
    }
    abstract part def Wire :> ElectricalComponent, ConductorProduct {
        attribute conductorArea : ScalarValues::Real [0..1]; // review unit: mm2
        attribute ratedVoltage : ScalarValues::Real [0..1]; // review unit: V
    }
    abstract part def Cable :> ConductorProduct {
        attribute conductorCount : ScalarValues::Integer [0..1]; // review unit: count
        attribute ratedVoltage : ScalarValues::Real [0..1]; // review unit: V
    }
    abstract part def Display :> Component {
        action presentInformation [0..1];
    }
    abstract part def Packaging :> Component {
    }
    abstract part def Material {
        attribute density : ScalarValues::Real [0..1]; // review unit: kg/m3
        attribute materialDesignation : ScalarValues::String [0..1];
        attribute materialGrade : ScalarValues::String [0..1];
    }
    abstract part def DigitalObject {
    }
    abstract part def DigitalProduct :> DigitalObject {
    }
    abstract part def Firmware :> DigitalObject {
        attribute targetArchitecture : ScalarValues::String [0..1];
    }
    abstract part def DigitalComponent :> DigitalObject {
    }
    abstract part def Kit :> PhysicalObject {
    }
    abstract part def PowerConverter :> ElectricalModule {
        attribute inputVoltageMin : ScalarValues::Real [0..1]; // review unit: V
        attribute inputVoltageMax : ScalarValues::Real [0..1]; // review unit: V
        attribute outputVoltageNominal : ScalarValues::Real [0..1]; // review unit: V
        attribute efficiency : ScalarValues::Real [0..1]; // review unit: %
        action convertElectricalPower [0..1];
    }
    abstract part def BarePrintedCircuitBoard :> ElectronicComponent {
        attribute boardThickness : ScalarValues::Real [0..1]; // review unit: mm
        attribute copperLayerCount : ScalarValues::Integer [0..1]; // review unit: count
    }
    abstract part def PowerPCBA :> PrintedCircuitBoardAssembly {
        attribute ratedPower : ScalarValues::Real [0..1]; // review unit: W
    }
    abstract part def ControlPCBA :> PrintedCircuitBoardAssembly {
        action executeControl [0..1];
    }
    abstract part def CommunicationsPCBA :> PrintedCircuitBoardAssembly {
        action communicateData [0..1];
    }
    abstract part def FerriteCore :> MagneticComponent {
    }
    abstract part def Optocoupler :> Semiconductor {
        attribute isolationVoltage : ScalarValues::Real [0..1]; // review unit: V
        action transferSignalAcrossIsolation [0..1];
    }
    abstract part def Sensor :> ElectricalComponent {
        action sensePhysicalQuantity [0..1];
    }
    abstract part def CurrentSensor :> Sensor {
        attribute measurementCurrentMax : ScalarValues::Real [0..1]; // review unit: A
    }
    abstract part def TemperatureSensor :> Sensor {
        attribute measurementTemperatureMin : ScalarValues::Real [0..1]; // review unit: degC
        attribute measurementTemperatureMax : ScalarValues::Real [0..1]; // review unit: degC
    }
    abstract part def SurgeProtectionDevice :> ElectricalComponent {
        attribute surgeEnergyRating : ScalarValues::Real [0..1]; // review unit: J
    }
    abstract part def CircuitBreaker :> SwitchingDevice, OvercurrentProtectionDevice {
        attribute interruptRating : ScalarValues::Real [0..1]; // review unit: A
    }
    abstract part def ElectricalFilter :> ElectricalComponent {
        action filterElectricalSignal [0..1];
    }
    abstract part def FuseHolder :> Component {
        attribute ratedCurrent : ScalarValues::Real [0..1]; // review unit: A
        attribute ratedVoltage : ScalarValues::Real [0..1]; // review unit: V
    }
    abstract part def RelaySocket :> Component {
        attribute positionCount : ScalarValues::Integer [0..1]; // review unit: count
    }
    abstract part def TerminalBlock :> Connector {
    }
    abstract part def ConnectorContact :> Component {
        attribute ratedCurrent : ScalarValues::Real [0..1]; // review unit: A
        attribute contactFinish : ScalarValues::String [0..1];
    }
    abstract part def ConnectorHousing :> MechanicalComponent {
    }
    abstract part def WireTermination :> Component {
        attribute conductorAreaMin : ScalarValues::Real [0..1]; // review unit: mm2
        attribute conductorAreaMax : ScalarValues::Real [0..1]; // review unit: mm2
        attribute terminationStyle : ScalarValues::String [0..1];
    }
    abstract part def WireHarness :> CableAssembly {
    }
    abstract part def PowerCord :> CableAssembly {
    }
    abstract part def Busbar :> ElectricalComponent {
        attribute ratedCurrent : ScalarValues::Real [0..1]; // review unit: A
        attribute conductorArea : ScalarValues::Real [0..1]; // review unit: mm2
    }
    abstract part def ElectromechanicalActuator :> ElectricalComponent {
        action produceMotion [0..1];
    }
    abstract part def Fan :> ElectromechanicalActuator {
        attribute airflow : ScalarValues::Real [0..1]; // review unit: m3/s
    }
    abstract part def Meter :> ElectricalComponent {
    }
    abstract part def Antenna :> ElectricalComponent {
        attribute frequencyMin : ScalarValues::Real [0..1]; // review unit: Hz
        attribute frequencyMax : ScalarValues::Real [0..1]; // review unit: Hz
    }
    abstract part def Indicator :> Component {
    }
    abstract part def MountingBracket :> MechanicalComponent {
    }
    abstract part def Panel :> MechanicalComponent {
        attribute thickness : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def Cover :> MechanicalComponent {
    }
    abstract part def Seal :> MechanicalComponent {
    }
    abstract part def Guard :> MechanicalComponent {
    }
    abstract part def MechanicalSupport :> MechanicalComponent {
    }
    abstract part def Rail :> MechanicalSupport {
    }
    abstract part def Fitting :> MechanicalComponent {
    }
    abstract part def Handle :> MechanicalComponent {
    }
    abstract part def OpticalGuide :> MechanicalComponent {
    }
    abstract part def Tank :> MechanicalComponent {
        attribute capacity : ScalarValues::Real [0..1]; // review unit: L
    }
    abstract part def ThreadedFastener :> Fastener {
        attribute threadNominalDiameter : ScalarValues::Real [0..1]; // review unit: mm
        attribute threadPitch : ScalarValues::Real [0..1]; // review unit: mm
        attribute threadDesignation : ScalarValues::String [0..1];
        attribute threadSystem : ScalarValues::String [0..1];
    }
    abstract part def Screw :> ThreadedFastener {
        attribute shankLength : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def Bolt :> ThreadedFastener {
        attribute shankLength : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def Nut :> ThreadedFastener {
    }
    abstract part def Washer :> Fastener {
        attribute innerDiameter : ScalarValues::Real [0..1]; // review unit: mm
        attribute outerDiameter : ScalarValues::Real [0..1]; // review unit: mm
        attribute thickness : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def Rivet :> Fastener {
        attribute shankDiameter : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def Spacer :> MechanicalComponent {
        attribute spacing : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def ThreadedInsert :> ThreadedFastener {
    }
    abstract part def RetainingClip :> MechanicalComponent {
    }
    abstract part def CableRetention :> MechanicalComponent {
    }
    abstract part def CableGland :> CableRetention {
    }
    abstract part def Hinge :> MechanicalComponent {
    }
    abstract part def IdentificationLabel :> Component {
        attribute substrateMaterial : ScalarValues::String [0..1];
        attribute markingMethod : ScalarValues::String [0..1];
    }
    abstract part def ShippingContainer :> Packaging {
    }
    abstract part def ProtectivePackaging :> Packaging {
    }
    abstract part def Adhesive :> Material {
    }
    abstract part def Sealant :> Material {
    }
    abstract part def ThermalInterfaceMaterial :> Material {
        attribute thermalConductivity : ScalarValues::Real [0..1]; // review unit: W/(m*K)
    }
    abstract part def Coating :> Material {
    }
    abstract part def Lubricant :> Material {
    }
    abstract part def Tape :> Material {
        attribute width : ScalarValues::Real [0..1]; // review unit: mm
        attribute thickness : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def Foam :> Material {
    }
    abstract part def Sleeving :> Material {
        attribute innerDiameter : ScalarValues::Real [0..1]; // review unit: mm
    }
    abstract part def RawStock :> Material {
    }
    abstract part def SoftwareTool :> DigitalComponent {
        attribute supportedPlatform : ScalarValues::String [0..1];
    }
    abstract part def DeploymentPackage :> DigitalComponent {
    }
    abstract part def ConfigurationData :> DigitalComponent {
    }
}
