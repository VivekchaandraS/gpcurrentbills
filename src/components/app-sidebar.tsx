import { Link, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  BarChart3,
  Brain,
  Radar,
  Building2,
  FileText,
  Gauge,
  IndianRupee,
  LayoutDashboard,
  Lightbulb,
  MapPinned,
  Scale,
  Settings,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Droplets,
  Star,
  Zap,
  CalendarRange,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { LineChart } from "lucide-react";
import { useFilters } from "@/lib/filter-store";

const analytics = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Executive Summary", url: "/executive", icon: BarChart3 },
  { title: "Mandal Dashboard", url: "/mandals", icon: MapPinned },
  { title: "Gram Panchayat", url: "/gram-panchayat", icon: Building2 },
  { title: "Highest Consumers", url: "/consumers", icon: TrendingUp },
  { title: "Month Comparison", url: "/comparison", icon: CalendarRange },
  { title: "GP Monthly Trends", url: "/gp-monthly", icon: LineChart },
];

const technical = [
  { title: "Power Factor", url: "/power-factor", icon: Gauge },
  { title: "Maximum Demand", url: "/maximum-demand", icon: Activity },
  { title: "Load Utilisation", url: "/load-utilisation", icon: Zap },
  { title: "Peer Comparison", url: "/peer-comparison", icon: Scale },
];

const machineLearning = [
  { title: "Consumption Forecast", url: "/forecast", icon: Brain },
  { title: "Anomaly Detection", url: "/anomalies", icon: Radar },
];

const governance = [
  { title: "Financial Analysis", url: "/financial", icon: IndianRupee },
  { title: "Risk Ranking", url: "/risk", icon: ShieldAlert },
  { title: "Water Works", url: "/water-works", icon: Droplets },
  { title: "Street Lights", url: "/street-lights", icon: Lightbulb },
  { title: "AI Insights", url: "/ai-insights", icon: Sparkles },
  { title: "Reports", url: "/reports", icon: FileText },
  { title: "Settings", url: "/settings", icon: Settings },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const { favourites, setFilter } = useFilters();

  const renderGroup = (label: string, items: typeof analytics) => (
    <SidebarGroup>
      {!collapsed ? <SidebarGroupLabel>{label}</SidebarGroupLabel> : null}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.url}>
              <SidebarMenuButton asChild isActive={pathname === item.url} tooltip={item.title}>
                <Link to={item.url} className="flex items-center gap-2">
                  <item.icon className="size-4 shrink-0" />
                  <span className="truncate">{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex min-w-0 items-center gap-2 px-1 py-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Zap className="size-4" />
          </span>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">GP Vidyut BI</p>
              <p className="truncate text-[10px] text-sidebar-foreground/70">Panchayat Raj, Telangana</p>
            </div>
          ) : null}
        </div>
      </SidebarHeader>
      <SidebarContent>
        {renderGroup("Analytics", analytics)}
        {renderGroup("Technical", technical)}
        {renderGroup("Machine Learning", machineLearning)}
        {renderGroup("Governance", governance)}
        {favourites.length && !collapsed ? (
          <SidebarGroup>
            <SidebarGroupLabel>Favourites</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {favourites.map((f) => (
                  <SidebarMenuItem key={f}>
                    <SidebarMenuButton asChild>
                      <Link to="/gram-panchayat" onClick={() => setFilter({ gp: f })} className="flex items-center gap-2">
                        <Star className="size-4 shrink-0 fill-current text-sidebar-primary" />
                        <span className="truncate">{f}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>
    </Sidebar>
  );
}
