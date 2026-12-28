
import { connectToMongoDB, getDB, disconnectFromMongoDB } from "./config/db.js";

// Seed data mirrors the package content designed in the client app
// (agaricas-client: src/app/packages/[id]/page.jsx).
const packages = [
    {
        slug: "wedding-feast",
        name: "Wedding Feast",
        category: "Wedding",
        description:
            "An elegant dining experience designed to make your wedding celebration unforgettable. Enjoy a carefully curated menu, beautiful presentation and delicious food prepared for your special day.",
        price: 850,
        minGuests: 100,
        maxGuests: 500,
        image:
            "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=85",
        tag: "Popular Choice",
        features: [
            "Premium wedding menu",
            "Professional catering team",
            "Beautiful food presentation",
            "Freshly prepared dishes",
            "Customizable menu options",
        ],
        menuItems: [
            {
                category: "Welcome Drinks",
                items: [
                    ["Borhani", "Traditional spiced yogurt drink"],
                    ["Fresh Lemonade", "Refreshing lemon drink"],
                ],
            },
            {
                category: "Main Course",
                items: [
                    ["Chicken Roast", "Classic Bengali-style chicken roast"],
                    ["Mutton Rezala", "Rich and aromatic mutton curry"],
                    ["Kacchi Biryani", "Traditional fragrant biryani"],
                    ["Plain Polao", "Flavorful aromatic rice"],
                ],
            },
            {
                category: "Sides & Salad",
                items: [
                    ["Fresh Garden Salad", "Seasonal fresh vegetables"],
                    ["Jali Kebab", "Crispy spiced kebab"],
                    ["Mixed Vegetable", "Seasonal vegetable preparation"],
                ],
            },
            {
                category: "Desserts",
                items: [
                    ["Jorda", "Traditional sweet yellow rice"],
                    ["Firni", "Creamy rice pudding"],
                    ["Soft Drinks", "Assorted soft drinks"],
                ],
            },
        ],
        isFeatured: true,
        isActive: true,
    },
    {
        slug: "corporate-lunch",
        name: "Corporate Lunch",
        category: "Corporate",
        description:
            "Make your corporate meetings and business gatherings more enjoyable with professionally organized catering and delicious meals.",
        price: 550,
        minGuests: 30,
        maxGuests: 200,
        image:
            "https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=1200&q=85",
        tag: "Business Choice",
        features: [
            "Professional lunch menu",
            "Organized food service",
            "Freshly prepared meals",
            "Flexible menu options",
            "Suitable for office events",
        ],
        menuItems: [
            {
                category: "Welcome Drinks",
                items: [
                    ["Fresh Lemonade", "Chilled refreshing lemon drink"],
                    ["Mineral Water", "Bottled drinking water"],
                ],
            },
            {
                category: "Main Course",
                items: [
                    ["Chicken Biryani", "Aromatic rice with chicken"],
                    ["Chicken Curry", "Traditional chicken preparation"],
                    ["Vegetable Fried Rice", "Rice tossed with fresh vegetables"],
                ],
            },
            {
                category: "Sides",
                items: [
                    ["Fresh Salad", "Seasonal vegetable salad"],
                    ["Chicken Fry", "Crispy fried chicken"],
                ],
            },
            {
                category: "Desserts",
                items: [
                    ["Firni", "Traditional creamy dessert"],
                    ["Soft Drinks", "Assorted soft drinks"],
                ],
            },
        ],
        isFeatured: true,
        isActive: true,
    },
    {
        slug: "family-celebration",
        name: "Family Celebration",
        category: "Family",
        description:
            "Bring everyone together with a delicious spread made for family gatherings, reunions and memorable moments.",
        price: 650,
        minGuests: 20,
        maxGuests: 100,
        image:
            "https://images.unsplash.com/photo-1515003197210-e0cd7184f8b5?auto=format&fit=crop&w=1200&q=85",
        tag: "Family Favorite",
        features: [
            "Family-friendly menu",
            "Delicious traditional dishes",
            "Fresh ingredients",
            "Flexible food selection",
            "Friendly catering service",
        ],
        menuItems: [
            {
                category: "Welcome Drinks",
                items: [
                    ["Borhani", "Traditional yogurt-based drink"],
                    ["Fresh Juice", "Seasonal fruit juice"],
                ],
            },
            {
                category: "Main Course",
                items: [
                    ["Chicken Roast", "Bengali-style roasted chicken"],
                    ["Beef Bhuna", "Slow-cooked spicy beef"],
                    ["Morog Polao", "Fragrant rice with chicken"],
                ],
            },
            {
                category: "Sides",
                items: [
                    ["Vegetable Curry", "Fresh seasonal vegetables"],
                    ["Fresh Salad", "Crisp garden salad"],
                    ["Chicken Kebab", "Grilled spiced chicken"],
                ],
            },
            {
                category: "Desserts",
                items: [
                    ["Jorda", "Traditional sweet rice"],
                    ["Firni", "Creamy rice pudding"],
                ],
            },
        ],
        isFeatured: true,
        isActive: true,
    },
    {
        slug: "birthday-special",
        name: "Birthday Special",
        category: "Birthday",
        description:
            "Celebrate birthdays with delightful food, joyful moments and a menu that brings everyone together.",
        price: 450,
        minGuests: 15,
        maxGuests: 80,
        image:
            "https://images.unsplash.com/photo-1464349095431-e9a21285b5f3?auto=format&fit=crop&w=1200&q=85",
        tag: "Festive Choice",
        features: [
            "Birthday party menu",
            "Delicious party dishes",
            "Fresh food preparation",
            "Flexible menu selection",
            "Suitable for all ages",
        ],
        menuItems: [
            {
                category: "Snacks",
                items: [
                    ["Chicken Nuggets", "Crispy bite-sized chicken"],
                    ["French Fries", "Golden crispy potato fries"],
                    ["Mini Sandwich", "Freshly prepared party sandwiches"],
                ],
            },
            {
                category: "Main Course",
                items: [
                    ["Chicken Fried Rice", "Rice tossed with chicken and vegetables"],
                    ["Chicken Fry", "Crispy fried chicken"],
                    ["Pasta", "Creamy party-style pasta"],
                ],
            },
            {
                category: "Desserts",
                items: [
                    ["Birthday Cake", "Celebration cake"],
                    ["Chocolate Brownie", "Rich chocolate dessert"],
                ],
            },
            {
                category: "Drinks",
                items: [
                    ["Soft Drinks", "Assorted chilled drinks"],
                    ["Mineral Water", "Bottled drinking water"],
                ],
            },
        ],
        isFeatured: false,
        isActive: true,
    },
    {
        slug: "premium-buffet",
        name: "Premium Buffet",
        category: "Wedding",
        description:
            "Experience premium buffet catering with an impressive selection of dishes, elegant presentation and exceptional food quality.",
        price: 1100,
        minGuests: 100,
        maxGuests: 400,
        image:
            "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=85",
        tag: "Premium",
        features: [
            "Premium buffet selection",
            "Elegant food presentation",
            "Multiple menu options",
            "Professional service team",
            "Freshly prepared dishes",
        ],
        menuItems: [
            {
                category: "Welcome Drinks",
                items: [
                    ["Borhani", "Special traditional yogurt drink"],
                    ["Fresh Fruit Juice", "Seasonal fruit refreshments"],
                ],
            },
            {
                category: "Main Course",
                items: [
                    ["Kacchi Biryani", "Premium traditional biryani"],
                    ["Mutton Rezala", "Rich slow-cooked mutton curry"],
                    ["Chicken Roast", "Specially marinated roast chicken"],
                    ["Beef Bhuna", "Traditional spicy beef preparation"],
                    ["Morog Polao", "Fragrant chicken rice"],
                ],
            },
            {
                category: "Sides & Starters",
                items: [
                    ["Grilled Chicken", "Herb-marinated grilled chicken"],
                    ["Jali Kebab", "Traditional crispy kebab"],
                    ["Fresh Salad", "Premium garden salad"],
                    ["Mixed Vegetables", "Seasonal vegetable selection"],
                ],
            },
            {
                category: "Desserts",
                items: [
                    ["Jorda", "Traditional sweet rice"],
                    ["Firni", "Creamy rice pudding"],
                    ["Rasmalai", "Soft milk-based dessert"],
                    ["Soft Drinks", "Assorted beverages"],
                ],
            },
        ],
        isFeatured: false,
        isActive: true,
    },
    {
        slug: "party-platter",
        name: "Party Platter",
        category: "Party",
        description:
            "A delightful food experience for casual parties, small celebrations and friendly get-togethers.",
        price: 400,
        minGuests: 10,
        maxGuests: 60,
        image:
            "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1200&q=85",
        tag: "Budget Friendly",
        features: [
            "Party-friendly food selection",
            "Freshly prepared dishes",
            "Flexible menu choices",
            "Perfect for small gatherings",
            "Convenient catering service",
        ],
        menuItems: [
            {
                category: "Starters",
                items: [
                    ["Chicken Nuggets", "Crispy chicken bites"],
                    ["French Fries", "Golden potato fries"],
                    ["Chicken Wings", "Spicy chicken wings"],
                ],
            },
            {
                category: "Main Course",
                items: [
                    ["Chicken Fried Rice", "Flavorful chicken fried rice"],
                    ["Chicken Pasta", "Creamy pasta with chicken"],
                    ["Mini Burger", "Freshly prepared mini burgers"],
                ],
            },
            {
                category: "Desserts",
                items: [
                    ["Brownie", "Chocolate brownie bites"],
                    ["Mini Pastry", "Assorted mini pastries"],
                ],
            },
            {
                category: "Drinks",
                items: [
                    ["Soft Drinks", "Assorted chilled beverages"],
                    ["Mineral Water", "Bottled drinking water"],
                ],
            },
        ],
        isFeatured: false,
        isActive: true,
    },
];

async function seedPackages() {
    try {
        await connectToMongoDB();

        const db = getDB();
        const collection = db.collection("packages");

        for (const pkg of packages) {
            const { ...data } = pkg;

            const result = await collection.updateOne(
                // Match by slug, or by name for documents seeded before slugs existed
                { $or: [{ slug: pkg.slug }, { name: pkg.name }] },
                {
                    $set: {
                        ...data,
                        updatedAt: new Date(),
                    },
                    $setOnInsert: {
                        createdAt: new Date(),
                    },
                },
                { upsert: true }
            );

            const action = result.upsertedCount > 0 ? "inserted" : "updated";
            console.log(`${action}: ${pkg.slug}`);
        }

        const total = await collection.countDocuments();
        console.log(`Done. Packages collection now has ${total} document(s).`);
    } catch (error) {
        console.error("Seed failed:", error);
        process.exitCode = 1;
    } finally {
        await disconnectFromMongoDB();
    }
}

seedPackages();
