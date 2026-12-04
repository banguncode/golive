import type { ApexOptions } from "apexcharts";
import { PageBreadcrumb } from "@/components/common/PageBreadcrumb";
import { ComponentCard } from "@/components/common/ComponentCard";
import { ApexChart } from "@/components/common/ApexChart";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function LineChartPage() {
  const options: ApexOptions = {
    colors: ["#465FFF", "#9CB9FF"],
    stroke: { curve: "straight", width: [2, 2] },
    fill: { type: "gradient", gradient: { opacityFrom: 0.45, opacityTo: 0 } },
    dataLabels: { enabled: false },
    xaxis: { categories: months },
    grid: { borderColor: "#E4E7EC" },
  };
  const series = [
    { name: "Primary Bitrate", data: [180, 190, 170, 160, 175, 165, 170, 205, 230, 210, 240, 235] },
    { name: "Backup Bitrate", data: [40, 30, 50, 40, 55, 40, 70, 100, 110, 120, 150, 140] },
  ];
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Line Chart" />
      <ComponentCard title="Line Chart 1">
        <ApexChart type="area" height={320} options={options} series={series} />
      </ComponentCard>
    </div>
  );
}

export function BarChartPage() {
  const options: ApexOptions = {
    colors: ["#465FFF"],
    plotOptions: { bar: { borderRadius: 6, columnWidth: "42%" } },
    dataLabels: { enabled: false },
    xaxis: { categories: months },
    grid: { borderColor: "#E4E7EC" },
  };
  const series = [{ name: "Sessions", data: [168, 385, 201, 298, 187, 195, 291, 110, 215, 390, 280, 112] }];
  return (
    <div className="space-y-6">
      <PageBreadcrumb title="Bar Chart" />
      <ComponentCard title="Bar Chart 1">
        <ApexChart type="bar" height={320} options={options} series={series} />
      </ComponentCard>
    </div>
  );
}
