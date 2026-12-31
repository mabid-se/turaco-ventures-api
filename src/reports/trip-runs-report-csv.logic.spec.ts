import { tripRunsCsvFileName, tripRunsReportCsv } from './trip-runs-report-csv.logic.js';
import { buildTripRunsReport } from './trip-runs-report.logic.js';

describe('tripRunsReportCsv (M6-06 AC-7)', () => {
  const report = buildTripRunsReport({
    range: { from: '2027-01-01', to: '2027-01-31' },
    runs: [
      {
        id: 'a',
        number: 'TR-2027-0001',
        title: 'Hunza Valley',
        status: 'completed',
        startDate: '2027-01-05',
        endDate: '2027-01-09',
        customerName: 'Khan, Ali',
        expected: 120_000,
        received: 80_000,
        spent: 35_000,
      },
      {
        id: 'b',
        number: 'TR-2027-0001',
        title: 'Skardu',
        status: 'planned',
        startDate: '2027-01-20',
        endDate: '2027-01-24',
        customerName: 'Sara',
        expected: null,
        received: 10_000,
        spent: 22_000,
      },
    ],
    categorySpend: [],
  });

  it('CSV header, one line per run and a total line', () => {
    expect(tripRunsReportCsv(report).split('\r\n')).toEqual([
      '﻿Start date,End date,Trip run,Customer,Status,Expected,Received,Balance due,Spent,Profit,Expected profit',
      '2027-01-05,2027-01-09,Hunza Valley,"Khan, Ali",Completed,120000,80000,40000,35000,45000,85000',
      '2027-01-20,2027-01-24,Skardu,Sara,Planned,,10000,,22000,-12000,',
      'Total,,,,,120000,90000,40000,57000,33000,85000',
      '',
    ]);
  });

  it('names the file after the range', () => {
    expect(tripRunsCsvFileName(report)).toBe('trip-runs-2027-01-01-to-2027-01-31.csv');
  });
});
