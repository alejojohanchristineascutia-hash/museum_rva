type MagazinePage = {
	heading: string;
	paragraphs: readonly string[];
};

export type Magazine = {
	id: string;
	issue: number;
	title: string;
	coverTitle: readonly string[];
	description: string;
	cover: string;
	ink: string;
	pages: readonly MagazinePage[];
};

const guides: readonly Omit<Magazine, 'issue'>[] = [
	{
		id: 'visitor-guide',
		title: 'Visitor Guide',
		coverTitle: ['Visitor', 'Guide'],
		description: 'A short guide to getting around the museum.',
		cover: '#30473d',
		ink: '#efdbab',
		pages: [
			{
				heading: 'Welcome to RVA Museum',
				paragraphs: [
					'You are in the Entrance Foyer. The door ahead leads into Main Hall, where the four galleries begin.',
					'Click the magazine stack to choose an issue. You can return to the foyer from Main Hall or at the end of your visit through Garden Hall.'
				]
			},
			{
				heading: 'Finding your way',
				paragraphs: [
					'Use W, A, S, and D or drag the joystick to move in any direction. Drag the scene or use the left and right arrow keys to look around. Select Turn around to look behind you.',
					'Walk up to a door and select it to enter the adjoining room. To retrace your route, turn around and use the door you came through.'
				]
			},
			{
				heading: 'Looking closer',
				paragraphs: [
					'Select a picture frame on either wall to see a larger view. Browse frames lists the works in the gallery you are currently visiting.',
					'Close the close-up to return to the same spot in the hall.'
				]
			}
		]
	},
	{
		id: 'gallery-catalogue',
		title: 'Gallery Catalogue',
		coverTitle: ['Gallery', 'Catalogue'],
		description: 'Four galleries and the details to look for in each.',
		cover: '#704038',
		ink: '#f4d6ad',
		pages: [
			{
				heading: 'Main Hall',
				paragraphs: [
					'Follow the oak floor beneath the barrel vault. Stone pilasters divide the room into three bays, with frames and small brass picture lights along both walls.',
					'Frames 01–06 hang here. The far door leads to Skylight Gallery.'
				]
			},
			{
				heading: 'Skylight Gallery',
				paragraphs: [
					'A continuous skylight runs above cool slate tiles. Thin dark frames stand out against the pale wall panels.',
					'Frames 07–12 hang here. Continue through the far door to reach The Salon.'
				]
			},
			{
				heading: 'The Salon',
				paragraphs: [
					'Burgundy walls, dark wood panelling, and brass chandeliers give this gallery its warmer, lower light.',
					'Frames 13–18 hang here. Garden Hall is through the far door.'
				]
			},
			{
				heading: 'Garden Hall',
				paragraphs: [
					'Plant pots and the timber canopy bring a courtyard feel indoors. The pictures sit inside soft green wall arches.',
					'Frames 19–24 hang here. The far door returns you to the Entrance Foyer.'
				]
			}
		]
	}
];

function page(heading: string, ...paragraphs: string[]): MagazinePage {
	return { heading, paragraphs };
}

const articles: readonly Pick<Magazine, 'id' | 'title' | 'description' | 'pages'>[] = [
	{
		id: 'under-the-vault', title: 'Under the Vault', description: 'Follow the curve of Main Hall’s ceiling.',
		pages: [
			page('Where the curve begins', 'Stand by the entrance to Main Hall and trace one pale rib from the top of a column to the middle of the ceiling. The next rib repeats that curve farther down the room. The gaps between them give the long view a steady rhythm.'),
			page('Look down the center', 'From the aisle, the ribs line up with the hanging fixtures. Move toward a wall and look up again. The nearest curve fills more of your view, and the ceiling feels wider on the side you are facing.')
		]
	},
	{
		id: 'oak-underfoot', title: 'Oak Underfoot', description: 'The furniture and flooring in Main Hall.',
		pages: [
			page('Follow the seams', 'Look down as you enter Main Hall. The oak boards run along the corridor, but the short seams are offset from row to row. Follow one seam across the floor and notice how often it breaks.'),
			page('Near the bench', 'Walk around a bench and watch its legs against the lines in the floor. Their dark finish sets a clear boundary against the wood. The repeated boards also make it easy to see how far sideways you have moved.')
		]
	},
	{
		id: 'the-skylight', title: 'The Skylight', description: 'A view up through the second gallery.',
		pages: [
			page('A slot above the aisle', 'In Skylight Gallery, look up from the center. The ceiling steps back around a long, bright opening. Thin crossbars divide it into panes and carry your gaze toward the far door.'),
			page('A cooler room', 'Turn from the skylight to a side wall. The pale wall panels pick up the room’s blue-gray light, while the dark frames stay sharply defined. Compare that edge with a brass frame in Main Hall.')
		]
	},
	{
		id: 'stone-underfoot', title: 'Stone Underfoot', description: 'Read the floor as you cross the museum.',
		pages: [
			page('Slate by the window light', 'The slate-colored floor in Skylight Gallery is set out in square tiles. Their joints stand out most near your feet and get closer together toward the door, giving you a quick sense of the room’s depth.'),
			page('Change of pace', 'When you reach Garden Hall, compare its warmer tiles with the slate. Both floors use straight joints, but the terracotta tones sit closer to the color of the pots and timber above.')
		]
	},
	{
		id: 'an-evening-in-the-salon', title: 'An Evening in The Salon', description: 'Burgundy walls and warm brass lighting.',
		pages: [
			page('Light against burgundy', 'The Salon’s burgundy walls deepen at the corners, leaving the lighter margins around the pictures easy to find. The brass trims are narrow enough to catch the light without dominating the wall.'),
			page('The chandeliers', 'Pause below a fixture and look up. Several lamps share one horizontal arm. From farther down the hall, those fixtures rise into a line that points back toward the door.')
		]
	},
	{
		id: 'panels-and-mouldings', title: 'Panels and Mouldings', description: 'Small changes in depth along The Salon’s walls.',
		pages: [
			page('The band below the pictures', 'The lower band in The Salon is built from dark panels. Narrow upright pieces repeat at close intervals, while the top rail runs continuously through the room. Look along the wall to see where the rail casts a thin shadow.'),
			page('A trim at the ceiling', 'Now look at the ceiling edge. Brass-colored lines carry the same order overhead. The repeated lines help you find the bays even in the darker parts of the gallery.')
		]
	},
	{
		id: 'a-garden-indoors', title: 'A Garden Indoors', description: 'Pots, leaves, and the courtyard feeling of Garden Hall.',
		pages: [
			page('Leaves at the corners', 'The pots in Garden Hall stand near the ends of the room. Walk around one and notice which leaves overlap and which turn edge-on. Those changes give the simple plant silhouettes depth.'),
			page('The feeling of a courtyard', 'Look from a terracotta pot to the warm tiles beneath it, then up to the timber canopy. The small repetition of earth tones connects the plants, floor, and structure.')
		]
	},
	{
		id: 'between-the-beams', title: 'Between the Beams', description: 'The rhythm of Garden Hall’s timber canopy.',
		pages: [
			page('One beam at a time', 'Look up in Garden Hall and trace a timber beam from one side of the glowing canopy to the other. The beams stay level above the aisle while the pale panels between them draw your gaze ahead.'),
			page('Look back from the door', 'Turn around at the far end. The overhead spacing reads differently from that position, even though the beams themselves have not moved. Compare how many spans you can see from each end.')
		]
	},
	{
		id: 'anatomy-of-a-frame', title: 'Anatomy of a Frame', description: 'Trace a picture from the outer rail to the image.',
		pages: [
			page('Start at the wall', 'A frame starts with its outer rail. Move close to one, then step sideways. The rim, inner edge, and paper-colored mat catch different amounts of light as your angle changes.'),
			page('The border inside', 'Look at the strip of mat between the rail and the picture. That quiet border keeps the edge of the image easy to see. In the close-up viewer, try looking at the four corners of the picture in turn.')
		]
	},
	{
		id: 'the-gallery-label', title: 'The Gallery Label', description: 'Use the small plaques to find and revisit a work.',
		pages: [
			page('Find a number', 'The small signs beside the frames give each slot a number. If you find a picture you want to revisit, remember its number and whether it hangs on the left or right as you enter.'),
			page('Back to the picture', 'Browse frames lists the pictures in the room you are in. Use the number from the plaque to open the same picture again, then close it to continue from where you were standing.')
		]
	},
	{
		id: 'how-light-falls', title: 'How Light Falls', description: 'Compare three ways the museum lights its walls.',
		pages: [
			page('Light over one work', 'Look for the narrow fixtures above the picture frames. A fixture gives each work a small bright edge and draws attention to the surface directly below it.'),
			page('Light across a room', 'Compare the glow under a Salon chandelier with the long wash of light in Skylight Gallery. Pick a frame corner in each room and see how much of that corner is in shadow.')
		]
	},
	{
		id: 'warm-and-cool', title: 'Warm and Cool', description: 'Notice where the palette shifts from room to room.',
		pages: [
			page('Two approaches to pale walls', 'Main Hall and Skylight Gallery both have pale walls. Seen from their entrances, one reads warm and sandy while the other reads cool and gray. The floors and ceilings reinforce the difference.'),
			page('A different comparison', 'Try the same exercise with The Salon and Garden Hall. Choose a color that repeats in each room, then see whether you can find it in the fixtures, furnishings, and trim.')
		]
	},
	{
		id: 'near-and-far', title: 'Near and Far', description: 'Change your viewing distance to read an image differently.',
		pages: [
			page('Before you approach', 'Choose a frame from across a hall. Notice the main shape or the strongest contrast before walking closer. At this distance, fine details do not compete with the overall composition.'),
			page('Step in, then back out', 'Move close or open the image to inspect a small area. Return to the hall and step back again. See whether that detail changes what you notice first from farther away.')
		]
	},
	{
		id: 'color-pairs', title: 'Color Pairs', description: 'An exercise in comparing a picture with its surroundings.',
		pages: [
			page('Pick two colors', 'Choose one color from a picture and one from the wall around it. Think about which seems lighter and which feels stronger. You can describe the difference without naming either color.'),
			page('Compare another frame', 'Walk across the hall to a different work and try the same comparison. The frame and mat can shift which part of the picture feels brightest, even before you open the close-up.')
		]
	},
	{
		id: 'a-place-to-pause', title: 'A Place to Pause', description: 'See what a bench adds to the plan of a hall.',
		pages: [
			page('Where the furniture sits', 'Find a bench in one of the galleries. It sits away from the center line, leaving a clear path between the doors and giving visitors room to cross toward either wall.'),
			page('Choose a view', 'Stand beside the bench and turn toward a wall. Compare that position with the view from the doorway. From beside the bench, you may notice a pair of works you would have passed without stopping.')
		]
	},
	{
		id: 'doors-and-thresholds', title: 'Doors and Thresholds', description: 'The small architectural cues between galleries.',
		pages: [
			page('Read the sign above the door', 'Each door names the room beyond it. Find the sign before you approach, then watch for Open door once you are close enough. You can select the door itself or use the on-screen control.'),
			page('A change at the threshold', 'When you enter the next room, pause. Look down to see whether the flooring changed, then look up at the light. Turn around to see the door you used and retrace the route if you like.')
		]
	},
	{
		id: 'arches-and-alcoves', title: 'Arches and Alcoves', description: 'Compare a framed recess with a curved roof.',
		pages: [
			page('Along the wall', 'Face a frame in Garden Hall and trace the arch around its alcove. Follow the line down to the trim. The arch gives the work a wider boundary than its own frame.'),
			page('Across the room', 'In Main Hall, look at an arch rib instead. This curve spans the ceiling, joining the walls across the aisle. The same shape can draw attention to a single work or tie an entire room together.')
		]
	},
	{
		id: 'looking-left-looking-right', title: 'Looking Left, Looking Right', description: 'A way to look at a pair of pictures across an aisle.',
		pages: [
			page('Choose a bay', 'Stop between two frames that face each other. Turn toward one, then use Turn around to compare the one across the aisle. What caught your attention first on each side?'),
			page('Use the room as a ruler', 'Look at the height of the frames and the space above them. The bay makes those measurements easy to compare while the pictures themselves can feel quite different.')
		]
	},
	{
		id: 'a-detail-notebook', title: 'A Detail Notebook', description: 'Keep track of what you notice on a first visit.',
		pages: [
			page('Make one short note', 'Choose one frame and write a sentence about a detail you can point to. The line can be as simple as “the smallest shape is below the center.” Add the frame number so you can find it again.'),
			page('Read it after another room', 'Visit a second gallery before returning to the first picture. Read your note and see whether it still describes the detail you notice first. Write a new line if the picture reads differently now.')
		]
	},
	{
		id: 'at-the-entrance', title: 'At the Entrance', description: 'A closer look at the foyer and reading table.',
		pages: [
			page('Look around before the tour', 'The foyer is shorter than the gallery halls. Its table sits to one side so you can reach the reading stack without crossing directly in front of the Main Hall door.'),
			page('Take another issue', 'Choose All magazines to return to the stack and open something different. The foyer is linked to both Main Hall and Garden Hall, so you can come back for the issue you want at either end of the tour.')
		]
	},
	{
		id: 'slow-looking', title: 'Slow Looking', description: 'An unhurried visit to a single picture.',
		pages: [
			page('The first few seconds', 'Look at one image long enough to separate what you noticed first from what you noticed second. Give yourself time to trace a line or compare two nearby tones.'),
			page('One last look', 'Before moving on, decide which part you would show another visitor. Note its position in the picture so they can find it too. Then look away and see what you can still remember.')
		]
	},
	{
		id: 'materials-of-the-museum', title: 'Materials of the Museum', description: 'A short tour through oak, slate, brass, and terracotta.',
		pages: [
			page('Begin at floor level', 'Start with Main Hall’s oak, then look down again in Skylight Gallery and Garden Hall. Compare the direction of the joints, the amount of color variation, and how much light each surface seems to catch.'),
			page('Move up the wall', 'Find a metal trim, a painted panel, and a plaster surface. Turn slightly beside each one. A narrow line of shine reveals the metal more clearly than its color alone.')
		]
	},
	{
		id: 'one-more-lap', title: 'One More Lap', description: 'A second route through the same four halls.',
		pages: [
			page('Reverse the tour', 'Return to the foyer from Garden Hall and turn around. The door you just came through lets you start a second lap in the opposite direction. Notice which frame first comes into view on each return.'),
			page('Finish with a favorite', 'Choose a room you want to remember and pause at its entrance. Compare what stands out now with what you noticed on the first pass. You can finish the visit there or head back to the reading table.')
		]
	}
];

const coverPalettes = [
	['#41536a', '#e9dac3'], ['#734e38', '#f4d7a7'], ['#456052', '#ecdfbb'],
	['#623f54', '#f3d5c6'], ['#62552f', '#f2dda8'], ['#3a5c62', '#dbe9cf']
] as const;

const articleIssues = articles.map((article, index) => {
	const [cover, ink] = coverPalettes[index % coverPalettes.length];
	return { ...article, coverTitle: [article.title], cover, ink };
});

export const MAGAZINES: readonly Magazine[] = [...guides, ...articleIssues].map((magazine, index) => ({
	...magazine,
	issue: index + 1
}));
