"use client";

import { useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Html, OrbitControls, RoundedBox } from "@react-three/drei";
import type { Group, Mesh, MeshStandardMaterial } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Overview, OverviewListing } from "@/lib/api-client";
import { formatBrl } from "@/lib/format";
import {
    buildingWidth,
    layoutCity,
    layoutFence,
    layoutStock,
    loopPoint,
    STATION_COLORS,
    STOCK_COLORS,
    TONE_COLORS,
    truckSpeed,
    type Building,
} from "@/lib/maquete";

const BASE_W = 11;
const BASE_D = 9.4;
const BASE_TOP = 0.2;
const CITY_CENTER: [number, number] = [1.3, -0.7];
const WAREHOUSE_CENTER: [number, number] = [-3.5, -0.9];
const BRAND_YELLOW = "#ffdb1f";
const BRAND_BLUE = "#2463eb";
const ROAD = { hx: 5.05, hz: 4.3, width: 0.34 };
/** [x, z, scale]: decoration only — a maquette needs a little green. */
const TREES: number[][] = [
    [-0.6, 3.0, 0.8],
    [-4.75, 1.85, 0.9],
    [4.6, 2.9, 1],
    [4.65, -3.75, 0.85],
    [-4.7, -3.8, 0.9],
    [-1.75, -3.6, 0.75],
];

function Tree({ x, z, scale }: { x: number; z: number; scale: number }) {
    return (
        <group position={[x, BASE_TOP, z]} scale={scale}>
            <mesh position={[0, 0.12, 0]} castShadow>
                <cylinderGeometry args={[0.04, 0.05, 0.24, 8]} />
                <meshStandardMaterial color="#8b5e3c" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.42, 0]} castShadow>
                <coneGeometry args={[0.2, 0.5, 10]} />
                <meshStandardMaterial color="#3f9d58" roughness={0.8} />
            </mesh>
        </group>
    );
}

function Label({ children, position }: { children: React.ReactNode; position: [number, number, number] }) {
    return (
        <Html position={position} center distanceFactor={11} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
            <div className="rounded-lg border border-black/10 bg-white/95 px-2.5 py-1.5 text-[11px] leading-tight whitespace-nowrap text-neutral-900 shadow-lg">
                {children}
            </div>
        </Html>
    );
}

function Base() {
    return (
        <group>
            {/* Plinth: the brand yellow edge of the maquette. */}
            <RoundedBox args={[BASE_W + 0.5, 0.5, BASE_D + 0.5]} radius={0.18} smoothness={4} position={[0, -0.3, 0]} receiveShadow>
                <meshStandardMaterial color={BRAND_YELLOW} roughness={0.55} />
            </RoundedBox>
            <RoundedBox args={[BASE_W, 0.4, BASE_D]} radius={0.12} smoothness={4} position={[0, 0, 0]} receiveShadow>
                <meshStandardMaterial color="#eef1f5" roughness={0.9} />
            </RoundedBox>
            {/* City district and warehouse yard. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[CITY_CENTER[0], BASE_TOP + 0.005, CITY_CENTER[1]]} receiveShadow>
                <planeGeometry args={[6.4, 6.4]} />
                <meshStandardMaterial color="#d9dee6" roughness={1} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[WAREHOUSE_CENTER[0], BASE_TOP + 0.005, WAREHOUSE_CENTER[1]]} receiveShadow>
                <planeGeometry args={[3.2, 4.6]} />
                <meshStandardMaterial color="#dfe3d4" roughness={1} />
            </mesh>
            {/* Perimeter road the truck drives on. */}
            {[
                [0, ROAD.hz, ROAD.hx * 2 + ROAD.width, ROAD.width],
                [0, -ROAD.hz, ROAD.hx * 2 + ROAD.width, ROAD.width],
                [ROAD.hx, 0, ROAD.width, ROAD.hz * 2],
                [-ROAD.hx, 0, ROAD.width, ROAD.hz * 2],
            ].map(([x, z, w, d]) => (
                <mesh key={`${x}:${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[x!, BASE_TOP + 0.004, z!]} receiveShadow>
                    <planeGeometry args={[w!, d!]} />
                    <meshStandardMaterial color="#c3c8d0" roughness={1} />
                </mesh>
            ))}
            {TREES.map(([x, z, s]) => (
                <Tree key={`${x}:${z}`} x={x!} z={z!} scale={s!} />
            ))}
        </group>
    );
}

function BuildingMesh({
    building,
    width,
    selected,
    onSelect,
}: {
    building: Building;
    width: number;
    selected: boolean;
    onSelect: (listing: OverviewListing) => void;
}) {
    const [hovered, setHovered] = useState(false);
    const mesh = useRef<Mesh>(null);
    const color = TONE_COLORS[building.tone];
    const lift = selected ? 0.12 : hovered ? 0.06 : 0;

    useFrame((_, delta) => {
        if (!mesh.current) return;
        // Ease towards the target lift so hover/selection feel physical, not jumpy.
        mesh.current.position.y += (BASE_TOP + building.height / 2 + lift - mesh.current.position.y) * Math.min(1, delta * 10);
    });

    const x = CITY_CENTER[0] + building.x;
    const z = CITY_CENTER[1] + building.z;
    return (
        <group>
            <mesh
                ref={mesh}
                position={[x, BASE_TOP + building.height / 2, z]}
                castShadow
                receiveShadow
                onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                    event.stopPropagation();
                    setHovered(true);
                    document.body.style.cursor = "pointer";
                }}
                onPointerOut={() => {
                    setHovered(false);
                    document.body.style.cursor = "";
                }}
                onClick={(event: ThreeEvent<MouseEvent>) => {
                    event.stopPropagation();
                    onSelect(building.listing);
                }}
            >
                <boxGeometry args={[width, building.height, width]} />
                <meshStandardMaterial
                    color={color}
                    roughness={0.45}
                    metalness={0.05}
                    emissive={selected ? color : "#000000"}
                    emissiveIntensity={selected ? 0.35 : 0}
                />
                {/* Window bands, one per floor: what makes a bar read as a miniature building. */}
                {Array.from({ length: Math.max(0, Math.floor((building.height - 0.3) / 0.3)) }, (_, floor) => (
                    <mesh key={floor} position={[0, -building.height / 2 + 0.24 + floor * 0.3, 0]}>
                        <boxGeometry args={[width * 1.012, 0.07, width * 1.012]} />
                        <meshStandardMaterial color="#26303d" roughness={0.25} metalness={0.3} transparent opacity={0.55} />
                    </mesh>
                ))}
                {/* Roof slab, riding with the building: reads as a building, not a bar. */}
                <mesh position={[0, building.height / 2 + 0.025, 0]} castShadow>
                    <boxGeometry args={[width * 1.08, 0.05, width * 1.08]} />
                    <meshStandardMaterial color="#ffffff" roughness={0.6} />
                </mesh>
            </mesh>
            {hovered || selected ? (
                <Label position={[x, BASE_TOP + building.height + 0.55, z]}>
                    <p className="max-w-56 truncate font-semibold">{building.listing.title ?? building.listing.mlb}</p>
                    <p>
                        {formatBrl(building.listing.revenue)} · {building.listing.units} un
                    </p>
                </Label>
            ) : null}
        </group>
    );
}

function Warehouse({ stock }: { stock: Overview["stock"] }) {
    const stacks = useMemo(() => layoutStock(stock), [stock]);
    const [hovered, setHovered] = useState<string | null>(null);
    const [wx, wz] = WAREHOUSE_CENTER;
    const box = 0.26;
    return (
        <group>
            {/* Open shed: back wall, two sides and a roof — the stock stays visible from the front. */}
            <mesh position={[wx, BASE_TOP + 0.6, wz - 2]} castShadow receiveShadow>
                <boxGeometry args={[2.9, 1.2, 0.08]} />
                <meshStandardMaterial color="#8a95a5" roughness={0.8} />
            </mesh>
            {[-1.45, 1.45].map((dx) => (
                <mesh key={dx} position={[wx + dx, BASE_TOP + 0.6, wz - 0.95]} castShadow receiveShadow>
                    <boxGeometry args={[0.08, 1.2, 2.1]} />
                    <meshStandardMaterial color="#8a95a5" roughness={0.8} />
                </mesh>
            ))}
            <mesh position={[wx, BASE_TOP + 1.24, wz - 0.95]} castShadow>
                <boxGeometry args={[3.05, 0.07, 2.2]} />
                <meshStandardMaterial color={BRAND_BLUE} roughness={0.5} />
            </mesh>
            {stacks.length === 0 ? (
                <Label position={[wx, BASE_TOP + 0.4, wz + 0.4]}>Sem estoque lançado</Label>
            ) : null}
            {stacks.map((stack, index) => {
                const column = index % 4;
                const row = Math.floor(index / 4);
                const x = wx - 1.05 + column * 0.7;
                const z = wz - 1.55 + row * 0.75;
                return (
                    <group
                        key={stack.sku}
                        onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                            event.stopPropagation();
                            setHovered(stack.sku);
                        }}
                        onPointerOut={() => setHovered(null)}
                    >
                        {Array.from({ length: Math.max(1, stack.boxes) }, (_, level) => (
                            <mesh key={level} position={[x, BASE_TOP + box / 2 + level * (box + 0.01), z]} castShadow>
                                <boxGeometry args={[box * 1.5, box, box * 1.2]} />
                                <meshStandardMaterial
                                    color={stack.boxes === 0 ? "#e8e8e8" : STOCK_COLORS[stack.risk]}
                                    transparent={stack.boxes === 0}
                                    opacity={stack.boxes === 0 ? 0.35 : 1}
                                    roughness={0.85}
                                />
                            </mesh>
                        ))}
                        {hovered === stack.sku ? (
                            <Label position={[x, BASE_TOP + Math.max(1, stack.boxes) * (box + 0.01) + 0.35, z]}>
                                <p className="font-mono font-semibold">{stack.sku}</p>
                                {stack.location ? <p>Endereço {stack.location}</p> : null}
                                <p>
                                    {stack.qty} un{stack.minStock !== null ? ` · mín. ${stack.minStock}` : ""}
                                </p>
                                <p className={stack.risk === "repor" ? "font-semibold text-red-600" : stack.risk === "atencao" ? "text-amber-600" : ""}>
                                    {stack.coverageDays === null ? "sem vendas no período" : `dura ${stack.coverageDays.toLocaleString("pt-BR")} dias`}
                                    {stack.risk === "repor" ? " · repor" : ""}
                                </p>
                            </Label>
                        ) : null}
                    </group>
                );
            })}
        </group>
    );
}

function Fence({ days }: { days: Overview["days"] }) {
    const posts = useMemo(() => layoutFence(days), [days]);
    const [hovered, setHovered] = useState<string | null>(null);
    if (posts.length === 0) return null;
    // In front of the city only: the left front is the expedition line, which must stay visible.
    const start = LINE.x1 + 0.35;
    const span = ROAD.hx - 0.3 - start;
    const step = span / Math.max(posts.length, 1);
    const z = ROAD.hz - 0.55;
    return (
        <group>
            {posts.map((post, index) => {
                const x = start + step * (index + 0.5);
                const lossDay = post.profit < 0;
                return (
                    <group key={post.day}>
                        <mesh
                            position={[x, BASE_TOP + post.height / 2, z]}
                            castShadow
                            onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                                event.stopPropagation();
                                setHovered(post.day);
                            }}
                            onPointerOut={() => setHovered(null)}
                        >
                            <boxGeometry args={[step * 0.6, post.height, 0.12]} />
                            <meshStandardMaterial color={lossDay ? "#e23d3d" : hovered === post.day ? BRAND_YELLOW : BRAND_BLUE} roughness={0.5} />
                        </mesh>
                        {hovered === post.day ? (
                            <Label position={[x, BASE_TOP + post.height + 0.35, z]}>
                                <p className="font-semibold">{post.day.split("-").reverse().slice(0, 2).join("/")}</p>
                                <p>
                                    {formatBrl(post.revenue)} · lucro {formatBrl(post.profit)}
                                </p>
                            </Label>
                        ) : null}
                    </group>
                );
            })}
        </group>
    );
}

function Truck({ speed }: { speed: number }) {
    const group = useRef<Group>(null);
    useFrame(({ clock }) => {
        if (!group.current) return;
        const point = loopPoint(clock.getElapsedTime() * speed, ROAD.hx, ROAD.hz);
        group.current.position.set(point.x, BASE_TOP + 0.12, point.z);
        group.current.rotation.y = point.heading;
    });
    return (
        <group ref={group}>
            {/* Local +z is the front: cab ahead, yellow cargo box behind. */}
            <mesh position={[0, 0.07, -0.09]} castShadow>
                <boxGeometry args={[0.2, 0.2, 0.34]} />
                <meshStandardMaterial color={BRAND_YELLOW} roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.03, 0.17]} castShadow>
                <boxGeometry args={[0.2, 0.13, 0.15]} />
                <meshStandardMaterial color={BRAND_BLUE} roughness={0.4} />
            </mesh>
            {[
                [-0.11, -0.06, 0.17],
                [0.11, -0.06, 0.17],
                [-0.11, -0.06, -0.17],
                [0.11, -0.06, -0.17],
            ].map(([x, y, z]) => (
                <mesh key={`${x}${z}`} position={[x!, y!, z!]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.045, 0.045, 0.03, 12]} />
                    <meshStandardMaterial color="#222" />
                </mesh>
            ))}
        </group>
    );
}

/** Where the expedition line sits: in front of the warehouse, boxes flowing towards the road. */
const LINE = { x0: -4.85, x1: -1.25, z: 2.55 };
const STATION_X: Record<string, number> = { separacao: -4.25, embalagem: -3.05, expedicao: -1.85 };

function Person({ x, z }: { x: number; z: number }) {
    return (
        <group position={[x, BASE_TOP, z]}>
            <mesh position={[0, 0.13, 0]} castShadow>
                <cylinderGeometry args={[0.045, 0.06, 0.26, 10]} />
                <meshStandardMaterial color={BRAND_BLUE} roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.31, 0]} castShadow>
                <sphereGeometry args={[0.055, 12, 12]} />
                <meshStandardMaterial color="#f0c8a0" roughness={0.7} />
            </mesh>
        </group>
    );
}

function Beacon({ position }: { position: [number, number, number] }) {
    const mesh = useRef<Mesh>(null);
    useFrame(({ clock }) => {
        if (!mesh.current) return;
        const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 5);
        mesh.current.scale.setScalar(0.8 + 0.4 * pulse);
        (mesh.current.material as MeshStandardMaterial).emissiveIntensity = 0.6 + 1.4 * pulse;
    });
    return (
        <mesh ref={mesh} position={position}>
            <sphereGeometry args={[0.07, 16, 16]} />
            <meshStandardMaterial color="#e23d3d" emissive="#ff2a2a" emissiveIntensity={1} />
        </mesh>
    );
}

function MovingParcels() {
    const group = useRef<Group>(null);
    useFrame(({ clock }) => {
        if (!group.current) return;
        const span = LINE.x1 - LINE.x0;
        group.current.children.forEach((child, index) => {
            const t = (clock.getElapsedTime() * 0.12 + index / group.current!.children.length) % 1;
            child.position.x = LINE.x0 + 0.1 + t * (span - 0.2);
        });
    });
    return (
        <group ref={group}>
            {[0, 1, 2, 3, 4].map((index) => (
                <mesh key={index} position={[LINE.x0, BASE_TOP + 0.14, LINE.z]} castShadow>
                    <boxGeometry args={[0.13, 0.09, 0.11]} />
                    <meshStandardMaterial color="#c8a06a" roughness={0.85} />
                </mesh>
            ))}
        </group>
    );
}

/** The order flow: separation → packing → shipping, each station colored by how loaded it is on the peak day. */
function ExpeditionLine({ capacity }: { capacity: Overview["capacity"] }) {
    const [hovered, setHovered] = useState<string | null>(null);
    return (
        <group>
            {/* Conveyor belt. */}
            <mesh position={[(LINE.x0 + LINE.x1) / 2, BASE_TOP + 0.05, LINE.z]} castShadow receiveShadow>
                <boxGeometry args={[LINE.x1 - LINE.x0, 0.1, 0.2]} />
                <meshStandardMaterial color="#3a4250" roughness={0.6} />
            </mesh>
            <MovingParcels />
            {capacity.stations.map((station) => {
                const x = STATION_X[station.key] ?? 0;
                const color = STATION_COLORS[station.status];
                const deskZ = LINE.z - 0.42;
                return (
                    <group
                        key={station.key}
                        onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                            event.stopPropagation();
                            setHovered(station.key);
                        }}
                        onPointerOut={() => setHovered(null)}
                    >
                        <mesh position={[x, BASE_TOP + 0.13, deskZ]} castShadow receiveShadow>
                            <boxGeometry args={[0.8, 0.26, 0.42]} />
                            <meshStandardMaterial color={color} roughness={0.5} emissive={station.bottleneck ? color : "#000"} emissiveIntensity={station.bottleneck ? 0.25 : 0} />
                        </mesh>
                        {Array.from({ length: Math.min(3, station.people) }, (_, i) => (
                            <Person key={i} x={x - 0.22 + i * 0.22} z={deskZ - 0.38} />
                        ))}
                        {station.bottleneck ? <Beacon position={[x, BASE_TOP + 0.5, deskZ]} /> : null}
                        {station.bottleneck || hovered === station.key ? (
                            <Label position={[x, BASE_TOP + (station.bottleneck ? 0.85 : 0.6), deskZ]}>
                                {station.bottleneck ? <p className="font-bold text-red-600">⚠ GARGALO</p> : null}
                                <p className="font-semibold">{station.label}</p>
                                <p>
                                    {station.capacityPerDay} ped/dia · pico{" "}
                                    {Number.isFinite(station.utilizationPeak) ? `${Math.round(station.utilizationPeak * 100)}%` : "—"}
                                </p>
                            </Label>
                        ) : null}
                    </group>
                );
            })}
        </group>
    );
}

export interface SceneProps {
    overview: Overview;
    days: number;
    selected: string | null;
    onSelect: (listing: OverviewListing | null) => void;
    autoRotate: boolean;
    controlsRef: RefObject<OrbitControlsImpl | null>;
}

export default function Scene({ overview, days, selected, onSelect, autoRotate, controlsRef }: SceneProps) {
    const buildings = useMemo(() => layoutCity(overview.listings), [overview.listings]);
    const width = buildingWidth(buildings.length);
    return (
        <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ position: [11.2, 10.8, 13.5], fov: 30 }}
            gl={{ preserveDrawingBuffer: true, antialias: true }}
            onPointerMissed={() => onSelect(null)}
        >
            <hemisphereLight args={["#ffffff", "#c9d3e0", 0.9]} />
            <directionalLight
                position={[6, 12, 6]}
                intensity={1.6}
                castShadow
                shadow-mapSize={[2048, 2048]}
                shadow-camera-left={-8}
                shadow-camera-right={8}
                shadow-camera-top={8}
                shadow-camera-bottom={-8}
            />
            <Base />
            {buildings.map((building) => (
                <BuildingMesh
                    key={building.listing.mlb}
                    building={building}
                    width={width}
                    selected={selected === building.listing.mlb}
                    onSelect={onSelect}
                />
            ))}
            <Warehouse stock={overview.stock} />
            <ExpeditionLine capacity={overview.capacity} />
            <Fence days={overview.days} />
            <Truck speed={truckSpeed(overview.totals.orders, days)} />
            <ContactShadows position={[0, -0.56, 0]} opacity={0.35} scale={20} blur={2.5} far={4} />
            <OrbitControls
                ref={controlsRef}
                makeDefault
                enablePan={false}
                minDistance={9}
                maxDistance={26}
                minPolarAngle={0.25}
                maxPolarAngle={Math.PI / 2.25}
                autoRotate={autoRotate}
                autoRotateSpeed={0.6}
                target={[0, 0.2, 0.4]}
            />
        </Canvas>
    );
}
