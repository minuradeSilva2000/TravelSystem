// Simple PDF generator for local data
import jsPDF from 'jspdf';
import 'jspdf-autotable';

export const generateRouteReport = (routes, filters) => {
  try {
    // Create new PDF document
    const doc = new jsPDF();
    
    // Add title
    doc.setFontSize(20);
    doc.text('SLIIT Bus Route Report', 14, 15);
    
    // Add generation date
    doc.setFontSize(10);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 25);
    
    // Add filters information if any
    if (filters.search || filters.from || filters.to || filters.endDate) {
      doc.text('Active Filters:', 14, 35);
      let filterY = 42;
      
      if (filters.search) {
        doc.text(`- Search: "${filters.search}"`, 20, filterY);
        filterY += 7;
      }
      if (filters.from) {
        doc.text(`- From: ${filters.from}`, 20, filterY);
        filterY += 7;
      }
      if (filters.to) {
        doc.text(`- To: ${filters.to}`, 20, filterY);
        filterY += 7;
      }
      if (filters.endDate) {
        doc.text(`- Date: ${filters.endDate}`, 20, filterY);
        filterY += 7;
      }
    }
    
    // Add summary
    const certified = routes.filter(r => r.status?.toLowerCase() === 'certified').length;
    const pending = routes.filter(r => r.status?.toLowerCase() === 'pending').length;
    const totalRevenue = routes.reduce((sum, r) => sum + (parseFloat(r.price) || 0), 0);
    
    doc.text('Summary:', 14, filters.search || filters.from || filters.to || filters.endDate ? 70 : 40);
    doc.text(`- Total Routes: ${routes.length}`, 20, 77);
    doc.text(`- Certified: ${certified}`, 20, 84);
    doc.text(`- Pending: ${pending}`, 20, 91);
    doc.text(`- Total Revenue: LKR ${totalRevenue.toLocaleString()}`, 20, 98);
    
    // Prepare table data
    const tableData = routes.map(route => [
      route.busId || 'N/A',
      route.routeName || 'N/A',
      route.departureLocation || 'N/A',
      route.arrivalLocation || 'N/A',
      route.departureTime || 'N/A',
      route.arrivalTime || 'N/A',
      route.busType || 'N/A',
      route.status || 'N/A',
      `LKR ${route.price || '0'}`
    ]);
    
    // Add table
    doc.autoTable({
      head: [
        ['Bus ID', 'Route Name', 'From', 'To', 'Departure', 'Arrival', 'Bus Type', 'Status', 'Price']
      ],
      body: tableData,
      startY: filters.search || filters.from || filters.to || filters.endDate ? 115 : 85,
      theme: 'grid',
      styles: {
        fontSize: 8,
        headStyles: {
          fillColor: [59, 130, 246],
          textColor: 255,
          fontStyle: 'bold'
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245]
        }
      }
    });
    
    // Save the PDF
    doc.save('slit-bus-routes-report.pdf');
    
    return { success: true };
  } catch (error) {
    console.error('Error generating PDF:', error);
    return { success: false, error: error.message };
  }
};
