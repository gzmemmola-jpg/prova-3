import { TimeEntry, Project, Employee } from '../types.ts';

export const downloadCSV = (entries: TimeEntry[], projects: Project[], employees: Employee[]) => {
  // Header row
  const headers = ['Data', 'Dipendente', 'Ruolo', 'Progetto', 'Ore', 'Descrizione'];

  // Map data to rows
  const rows = entries.map(entry => {
    const employee = employees.find(e => e.id === entry.employeeId);
    const project = projects.find(p => p.id === entry.projectId);
    
    return [
      entry.date,
      employee?.name || 'N/A',
      employee?.role || 'N/A',
      project?.name || 'N/A',
      entry.hours.toFixed(2),
      `"${entry.description.replace(/"/g, '""')}"` // Escape quotes
    ];
  });

  // Combine header and rows
  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.join(','))
  ].join('\n');

  // Create blob and download link
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `timesheet_export_${new Date().toISOString().slice(0, 10)}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};