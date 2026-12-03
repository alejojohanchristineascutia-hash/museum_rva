export const BAY_CENTERS = [-2.9, -8.3, -13.7] as const;

type Palette = readonly [base: string, light: string, ink: string];

export type Exhibit = {
	id: string;
	side: 'left' | 'right';
	bay: 0 | 1 | 2;
	title: string;
	palette: Palette;
	image?: string;
	alt?: string;
	credit?: string;
};

export type HallId = 'main' | 'skylight' | 'salon' | 'garden';

// Place images under static/artworks/ and set image to 'artworks/your-file.jpg'.
export const EXHIBITS: Record<HallId, readonly Exhibit[]> = {
	main: [
		{ id: '01', side: 'left', bay: 0, title: 'Frame 01', palette: ['#8d4f3d', '#d5a17f', '#f8d6a8'] },
		{ id: '02', side: 'right', bay: 0, title: 'Frame 02', palette: ['#2f504a', '#84a694', '#d2d4a6'] },
		{ id: '03', side: 'left', bay: 1, title: 'Frame 03', palette: ['#394b60', '#8e9cac', '#d5d3bf'] },
		{ id: '04', side: 'right', bay: 1, title: 'Frame 04', palette: ['#8b6940', '#c5a975', '#f3dcb1'] },
		{ id: '05', side: 'left', bay: 2, title: 'Frame 05', palette: ['#676149', '#aa9f72', '#e3d6a5'] },
		{ id: '06', side: 'right', bay: 2, title: 'Frame 06', palette: ['#584452', '#a18792', '#e4c8b6'] }
	],
	skylight: [
		{ id: '07', side: 'left', bay: 0, title: 'Frame 07', palette: ['#344869', '#7e95b7', '#dce6f3'] },
		{ id: '08', side: 'right', bay: 0, title: 'Frame 08', palette: ['#a14e43', '#d9846b', '#f6d4af'] },
		{ id: '09', side: 'left', bay: 1, title: 'Frame 09', palette: ['#6c7756', '#adb68e', '#e5edce'] },
		{ id: '10', side: 'right', bay: 1, title: 'Frame 10', palette: ['#322c49', '#75698f', '#d9cde1'] },
		{ id: '11', side: 'left', bay: 2, title: 'Frame 11', palette: ['#5d7085', '#a2b7c3', '#eaf2ed'] },
		{ id: '12', side: 'right', bay: 2, title: 'Frame 12', palette: ['#926344', '#bb8d68', '#f3d8b5'] }
	],
	salon: [
		{ id: '13', side: 'left', bay: 0, title: 'Frame 13', palette: ['#214942', '#588171', '#d9ce94'] },
		{ id: '14', side: 'right', bay: 0, title: 'Frame 14', palette: ['#623d56', '#ae7d8c', '#eac6b3'] },
		{ id: '15', side: 'left', bay: 1, title: 'Frame 15', palette: ['#72563e', '#bd9160', '#f2d198'] },
		{ id: '16', side: 'right', bay: 1, title: 'Frame 16', palette: ['#334257', '#64788f', '#d1c7a9'] },
		{ id: '17', side: 'left', bay: 2, title: 'Frame 17', palette: ['#7c453b', '#b47355', '#e9b881'] },
		{ id: '18', side: 'right', bay: 2, title: 'Frame 18', palette: ['#4f5440', '#8c9370', '#dfd4a2'] }
	],
	garden: [
		{ id: '19', side: 'left', bay: 0, title: 'Frame 19', palette: ['#496c55', '#8eac83', '#e4e7ad'] },
		{ id: '20', side: 'right', bay: 0, title: 'Frame 20', palette: ['#a05e47', '#d99e76', '#f6d4a4'] },
		{ id: '21', side: 'left', bay: 1, title: 'Frame 21', palette: ['#406764', '#77a49e', '#d0e3c0'] },
		{ id: '22', side: 'right', bay: 1, title: 'Frame 22', palette: ['#8d733d', '#c7a66b', '#eee0a2'] },
		{ id: '23', side: 'left', bay: 2, title: 'Frame 23', palette: ['#62684a', '#a9ab7a', '#ece4b2'] },
		{ id: '24', side: 'right', bay: 2, title: 'Frame 24', palette: ['#765152', '#bb8b7e', '#efc2aa'] }
	]
};
