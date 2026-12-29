import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActionLogRecord } from "@/lib/api-client";

export function ActionLogList({ entries }: { entries: ActionLogRecord[] }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Atividade recente</CardTitle>
            </CardHeader>
            <CardContent>
                {entries.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhuma atividade registrada ainda.</p>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Data</TableHead>
                                <TableHead>MLB</TableHead>
                                <TableHead>Branch</TableHead>
                                <TableHead>Ação</TableHead>
                                <TableHead>Motivo</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {entries.map((entry) => (
                                <TableRow key={entry.id}>
                                    <TableCell>{new Date(entry.createdAt).toLocaleString("pt-BR")}</TableCell>
                                    <TableCell>{entry.mlb}</TableCell>
                                    <TableCell>{entry.branch}</TableCell>
                                    <TableCell>{entry.action}</TableCell>
                                    <TableCell>{entry.reason}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </CardContent>
        </Card>
    );
}
