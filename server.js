// server.js - Backend Node.js pour le bot Discord
const express = require('express');
const cors = require('cors');
const { Client, GatewayIntentBits } = require('discord.js');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // Pour servir l'HTML

let bot = null;
let botStats = {
    connected: false,
    servers: 0,
    members: 0,
    messagesSent: 0
};

// Route pour connecter le bot
app.post('/api/connect', async (req, res) => {
    const { token } = req.body;

    if (!token) {
        return res.status(400).json({ error: 'Token manquant' });
    }

    try {
        // Créer une nouvelle instance du bot
        bot = new Client({
            intents: [
                GatewayIntentBits.Guilds,
                GatewayIntentBits.GuildMembers,
                GatewayIntentBits.GuildMessages,
                GatewayIntentBits.DirectMessages
            ]
        });

        // Événement de connexion
        bot.once('ready', () => {
            console.log(`✅ Bot connecté : ${bot.user.tag}`);
            
            // Mettre à jour les stats
            botStats.connected = true;
            botStats.servers = bot.guilds.cache.size;
            botStats.members = bot.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0);

            // Définir le statut
            bot.user.setActivity('by save', { type: 'PLAYING' });
        });

        // Connexion du bot
        await bot.login(token);

        res.json({
            success: true,
            message: 'Bot connecté avec succès',
            user: bot.user.tag,
            stats: botStats
        });

    } catch (error) {
        console.error('❌ Erreur de connexion:', error);
        res.status(500).json({
            error: 'Échec de la connexion',
            details: error.message
        });
    }
});

// Route pour envoyer des DM à tous les membres d'un serveur
app.post('/api/dm-all', async (req, res) => {
    const { serverId, message } = req.body;

    if (!bot || !bot.isReady()) {
        return res.status(400).json({ error: 'Bot non connecté' });
    }

    if (!serverId || !message) {
        return res.status(400).json({ error: 'Données manquantes' });
    }

    try {
        const guild = bot.guilds.cache.get(serverId);

        if (!guild) {
            return res.status(404).json({ error: 'Serveur non trouvé' });
        }

        // Récupérer tous les membres
        await guild.members.fetch();

        let sent = 0;
        let failed = 0;
        const results = [];

        // Envoyer les DM
        for (const [memberId, member] of guild.members.cache) {
            if (member.user.bot) continue; // Ignorer les bots

            try {
                await member.send(message);
                sent++;
                botStats.messagesSent++;
                results.push({
                    user: member.user.tag,
                    success: true
                });
                
                // Petit délai pour éviter le rate limit
                await new Promise(resolve => setTimeout(resolve, 1000));

            } catch (error) {
                failed++;
                results.push({
                    user: member.user.tag,
                    success: false,
                    error: error.message
                });
            }
        }

        res.json({
            success: true,
            sent,
            failed,
            total: sent + failed,
            results
        });

    } catch (error) {
        console.error('❌ Erreur lors de l\'envoi des DM:', error);
        res.status(500).json({
            error: 'Échec de l\'envoi des DM',
            details: error.message
        });
    }
});

// Route pour obtenir les statistiques
app.get('/api/stats', (req, res) => {
    if (bot && bot.isReady()) {
        botStats.servers = bot.guilds.cache.size;
        botStats.members = bot.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0);
    }
    res.json(botStats);
});

// Route pour obtenir la liste des serveurs
app.get('/api/servers', (req, res) => {
    if (!bot || !bot.isReady()) {
        return res.status(400).json({ error: 'Bot non connecté' });
    }

    const servers = bot.guilds.cache.map(guild => ({
        id: guild.id,
        name: guild.name,
        memberCount: guild.memberCount,
        icon: guild.iconURL()
    }));

    res.json({ servers });
});

// Route pour déconnecter le bot
app.post('/api/disconnect', async (req, res) => {
    if (bot) {
        await bot.destroy();
        bot = null;
        botStats.connected = false;
        res.json({ success: true, message: 'Bot déconnecté' });
    } else {
        res.status(400).json({ error: 'Aucun bot connecté' });
    }
});

// Démarrer le serveur
app.listen(PORT, () => {
    console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
    console.log(`📱 Interface web accessible à l'adresse ci-dessus`);
});

// Gestion des erreurs
process.on('unhandledRejection', error => {
    console.error('❌ Erreur non gérée:', error);
});
