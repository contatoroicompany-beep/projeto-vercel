import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Scenario } from "@/lib/api-client";

export function ScenarioList({ scenarios }: { scenarios: Scenario[] }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Cenários ativos</CardTitle>
            </CardHeader>
            <CardContent>
                {scenarios.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum cenário configurado ainda.</p>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nome</TableHead>
                                <TableHead>MLBs filtrados</TableHead>
                                <TableHead>Ativo</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {scenarios.map((scenario) => (
                                <TableRow key={scenario.id}>
                                    <TableCell>{scenario.name}</TableCell>
                                    <TableCell>{scenario.mlbFilter.join(", ") || "—"}</TableCell>
                                    <TableCell>{scenario.active ? "Sim" : "Não"}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </CardContent>
        </Card>
    );
}
